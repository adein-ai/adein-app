import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
const cfg=localEnv({vendors:true});
const {createClient}=await import('@supabase/supabase-js');
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');
const {createBatch,vendorFor}=await import('../../lib/visibility/v3/runs-store.ts');
const {loadWorkspacePrompts}=await import('../../lib/visibility/v3/scheduler.ts');
const {executeRun,completeRun}=await import('../../lib/visibility/v3/worker.ts');
const {loadV3Samples,splitSeries,isObservedRow}=await import('../../lib/visibility/v3/read-model.ts');
const {toObservations}=await import('../../lib/visibility/v3/headline.ts');
const {computeVisibility,computeProminence}=await import('../../lib/visibility/v3/metrics.ts');
const {ANALYSIS_VERSION}=await import('../../lib/visibility/v3/constants.ts');
const WS='8393f92c-dc67-4dea-83dc-358b38427974';
process.env.VISIBILITY_V3_ENABLED='false';process.env.VISIBILITY_V3_WORKSPACES=WS;
const admin=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const deps=defaultDeps({supabase:admin,extraTickJobs:[]});
const file='dry-run/scoring-v3-validation/PARALLEL-HYBRID.json';
const state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{testId:randomUUID(),createdAt:new Date().toISOString(),workspace:WS,environment:'Real vendors; local Supabase; explicit hybrid methods; on_demand worker kind for direct Claude; concurrent engine workers; production HTTP/quota route not invoked',rounds:[]};
const save=()=>writeFileSync(file,JSON.stringify(state,null,2));
const must=async q=>{const r=await q;if(r.error)throw Error(r.error.code);return r.data;};
const spent=await deps.monthlySpend(undefined,deps.now());if(!spent)throw Error('Spend unavailable');
state.initialSpendUsd??=spent.totalUsd;state.spendCeilingUsd??=Math.ceil(spent.totalUsd+20);
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD=String(state.spendCeilingUsd);
const prompts=await loadWorkspacePrompts(WS,'pro',deps);
if(prompts.length!==40||prompts.some(p=>p.isBranded))throw Error('Expected same 40 unbranded prompts');
state.promptJobs=prompts;save();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const terminal=new Set(['completed','partial','failed','expired','cancelled']);
const score=rows=>{const obs=toObservations(splitSeries(rows.filter(isObservedRow)).primary);return {...computeVisibility(obs),...computeProminence(obs)};};
for(let n=1;n<=3;n++){
 let round=state.rounds.find(r=>r.number===n);
 if(round?.finishedAt){console.log('Already finished '+n);continue;}
 if(round)throw Error('Existing in-progress round; inspect before resuming to avoid duplicate calls');
 const methods={chatgpt:'browser_collector',gemini:n===3?'api':'browser_collector',claude:'api',perplexity:'api'};
 const start=Date.now();
 const batch=await createBatch({workspaceId:WS,kind:'on_demand',engines:Object.entries(methods).map(([engine,collectionMethod])=>({engine,collectionMethod,vendor:vendorFor(engine,collectionMethod)})),market:'IN',language:'en',scheduledFor:new Date().toISOString().slice(0,10),promptJobs:prompts,runKeyPrefix:`parallel-hybrid:${state.testId}:${n}`},deps);
 if(batch.runs.length!==4)throw Error('Expected four runs');
 round={number:n,batchId:batch.batchId,startedAt:new Date(start).toISOString(),enqueueMs:Date.now()-start,methods,runIds:batch.runs.map(r=>r.id),engines:{},vendorErrors:[]};state.rounds.push(round);save();
 // Capture only vendor error type/message, never request headers or credentials.
 const nativeFetch=globalThis.fetch;
 globalThis.fetch=async(...args)=>{const res=await nativeFetch(...args);if(!res.ok){let url;try{url=new URL(typeof args[0]==='string'?args[0]:args[0].url??String(args[0]));}catch{}if(url&&['api.anthropic.com','api.perplexity.ai','api.openai.com','generativelanguage.googleapis.com','api.brightdata.com'].includes(url.hostname)){let error;try{const b=await res.clone().json();error={type:b.error?.type??b.error?.status,message:String(b.error?.message??'').slice(0,600)};}catch{error={message:'Non-JSON error'};}round.vendorErrors.push({at:new Date().toISOString(),host:url.hostname,status:res.status,...error});save();}}return res;};
 console.log(JSON.stringify({event:'round_started',round:n,batchId:batch.batchId,methods,enqueueMs:round.enqueueMs}));
 const getRun=id=>must(admin.from('visibility_runs').select('*').eq('id',id).single());
 const timer=setInterval(async()=>{try{const runs=await must(admin.from('visibility_runs').select('engine,status,delivered_count,expected_count').eq('batch_id',batch.batchId));console.log(JSON.stringify({round:n,elapsedSeconds:Math.round((Date.now()-start)/1000),runs}));}catch{}},15000);
 try{
 await Promise.all(batch.runs.map(async run=>{
  const dispatchedAt=Date.now();round.engines[run.engine]={dispatchedSeconds:(dispatchedAt-start)/1000};save();
  try{
   await executeRun(run.id,deps);
   for(;;){const r=await getRun(run.id);if(terminal.has(r.status))break;if(Date.now()-start>20*60000){round.engines[run.engine].timedOut=true;break;}if(r.status==='submitted')await completeRun(run.id,deps);else if(r.status==='queued')await executeRun(run.id,deps);else {round.engines[run.engine].unexpectedState=r.status;break;}await sleep(5000);}
  }catch(e){round.engines[run.engine].runnerError=e instanceof Error?e.name:String(e);}
  const r=await getRun(run.id);Object.assign(round.engines[run.engine],{elapsedSeconds:(Date.now()-dispatchedAt)/1000,status:r.status,delivered:r.delivered_count,expected:r.expected_count,error:r.error,startedAt:r.started_at,completedAt:r.completed_at});save();
  console.log(JSON.stringify({event:'engine_finished',round:n,engine:run.engine,...round.engines[run.engine]}));
 }));
 }finally{clearInterval(timer);globalThis.fetch=nativeFetch;}
 await deps.paidJournal.flush();round.elapsedSeconds=(Date.now()-start)/1000;
 const loaded=await loadV3Samples(WS,28,{supabase:admin,now:()=>new Date()});
 const rows=loaded.rows.filter(r=>r.run.batch_id===batch.batchId);round.metrics=score(rows);round.byEngine=Object.fromEntries(Object.keys(methods).map(e=>[e,score(rows.filter(r=>r.raw.engine===e))]));
 const raw=await must(admin.from('visibility_raw_answers').select('id,engine,status,error,generated_at,answer_text,prompt_text,citations,collection_method,request_hash').in('run_id',round.runIds));
 const analyses=await must(admin.from('visibility_analyses').select('*').in('raw_answer_id',raw.map(r=>r.id)).eq('analysis_version',ANALYSIS_VERSION));
 round.rawErrors=raw.filter(r=>r.status==='error').map(r=>({engine:r.engine,error:r.error}));round.analysisErrors=analyses.filter(a=>a.error).map(a=>({rawId:a.raw_answer_id,status:a.status,error:a.error}));
 round.firstAnswerSeconds=raw.length?(Math.min(...raw.map(r=>Date.parse(r.generated_at)))-start)/1000:null;
 const spend=await must(admin.from('llm_spend_events').select('engine,stage,cost_estimate').in('run_id',round.runIds));round.estimatedSpendUsd=spend.reduce((s,r)=>s+Number(r.cost_estimate??0),0);
 round.complete=round.metrics.analysedAnswers===160&&Object.values(round.engines).every(e=>e.status==='completed'&&e.delivered===40);
 round.finishedAt=new Date().toISOString();save();
 writeFileSync(`dry-run/scoring-v3-validation/PARALLEL-HYBRID-R${n}-ANSWERS.json`,JSON.stringify({raw,analyses},null,2));
 console.log(JSON.stringify({event:'round_finished',number:n,seconds:round.elapsedSeconds,metrics:round.metrics,complete:round.complete,spend:round.estimatedSpendUsd}));
}
console.log('All three requested rounds finished.');
