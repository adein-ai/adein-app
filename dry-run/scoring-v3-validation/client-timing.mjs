import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { localEnv } from '../scan-v3-verification/local-env.mjs';
const cfg = localEnv({vendors:true});
const {createClient} = await import('@supabase/supabase-js');
const {defaultDeps} = await import('../../lib/visibility/v3/deps.ts');
const {enqueueOnDemandBatch} = await import('../../lib/visibility/v3/on-demand.ts');
const {executeBatchRuns} = await import('../../lib/visibility/v3/worker.ts');
const {loadWorkspaceRoster} = await import('../../lib/visibility/v3/roster.ts');
const {loadV3Samples,splitSeries,isObservedRow} = await import('../../lib/visibility/v3/read-model.ts');
const {toObservations} = await import('../../lib/visibility/v3/headline.ts');
const {computeVisibility,computeProminence} = await import('../../lib/visibility/v3/metrics.ts');
const admin=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const deps=defaultDeps({supabase:admin,extraTickJobs:[]});
const priorSpend=await deps.monthlySpend(undefined,deps.now());
if(!priorSpend)throw Error('Spend ledger unavailable');
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD=String(Math.ceil(priorSpend.totalUsd+15));
console.log(JSON.stringify({priorSpendUsd:priorSpend.totalUsd,testAllowanceUsd:15,generationConcurrency:process.env.VISIBILITY_GENERATION_CONCURRENCY??'default 4',analysisConcurrency:process.env.VISIBILITY_ANALYSIS_CONCURRENCY??'default 6'}));
const WS='8393f92c-dc67-4dea-83dc-358b38427974';
process.env.VISIBILITY_V3_ENABLED='false';
process.env.VISIBILITY_V3_WORKSPACES=WS;
const file='dry-run/scoring-v3-validation/CLIENT-TIMING.json';
const state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{environment:'Local Supabase with real vendor APIs; production enqueue and executeBatchRuns; excludes HTTP/auth/browser rendering and serverless cutoff',rounds:[]};
const save=()=>writeFileSync(file,JSON.stringify(state,null,2));
const must=async q=>{const r=await q;if(r.error)throw Error(r.error.code);return r.data;};
const roster=await loadWorkspaceRoster(WS,deps);
const prompts=await must(admin.from('kb_prompts').select('id,is_branded').eq('workspace_id',WS));
if(prompts.length!==40||prompts.some(p=>p.is_branded)||roster.entitledEngines.length!==4)throw Error('Expected 40 unbranded prompts and four engines: '+JSON.stringify({prompts:prompts.length,engines:roster.entitledEngines}));
const user=await must(admin.from('workspace_members').select('user_id').eq('workspace_id',WS).limit(1).single());
for(let round=1;round<=3;round++){
 if(state.rounds.some(r=>r.round===round)){console.log('Already recorded round '+round);continue;}
 const start=Date.now();
 const queued=await enqueueOnDemandBatch({workspaceId:WS,kind:'on_demand',requestedBy:user.user_id},deps);
 if(!queued.ok){state.stopped=queued;save();console.log(JSON.stringify(queued));break;}
 const entry={round,batchId:queued.batchId,startedAt:new Date(start).toISOString(),enqueueMs:Date.now()-start};
 state.rounds.push(entry);save();
 console.log(JSON.stringify({event:'queued',...entry}));
 const runs=()=>must(admin.from('visibility_runs').select('id,engine,status,expected_count,delivered_count,started_at,completed_at,collection_method,error').eq('batch_id',queued.batchId));
 const timer=setInterval(async()=>{try{console.log(JSON.stringify({elapsedSeconds:Math.round((Date.now()-start)/1000),runs:await runs()}));}catch{console.log('Status read failed');}},15000);
 try{await executeBatchRuns(queued.batchId,deps);await deps.paidJournal.flush();}finally{clearInterval(timer);}
 entry.elapsedSeconds=(Date.now()-start)/1000;entry.runs=await runs();
 const loaded=await loadV3Samples(WS,28,{supabase:admin,now:()=>new Date()});
 const rows=loaded.rows.filter(r=>r.run.batch_id===queued.batchId);
 const score=rs=>{const obs=toObservations(splitSeries(rs.filter(isObservedRow)).primary);return {...computeVisibility(obs),...computeProminence(obs)};};
 entry.metrics=score(rows);entry.byEngine=Object.fromEntries(roster.entitledEngines.map(e=>[e,score(rows.filter(r=>r.raw.engine===e))]));
 const spend=await must(admin.from('llm_spend_events').select('engine,stage,cost_estimate').in('run_id',entry.runs.map(r=>r.id)));
 entry.estimatedSpendUsd=spend.reduce((s,r)=>s+Number(r.cost_estimate??0),0);
 entry.complete=entry.runs.length===4&&entry.runs.every(r=>r.status==='completed'&&r.delivered_count===40)&&entry.metrics.analysedAnswers===160;
 save();console.log(JSON.stringify({event:'round_complete',...entry}));
 if(!entry.complete){console.log('Stopped: incomplete round; no replacement calls.');break;}
}
