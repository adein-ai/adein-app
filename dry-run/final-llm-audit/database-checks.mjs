import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
const cfg=localEnv();
const {rateLimitShared}=await import('../../lib/rate-limit.ts');
const {createClient}=await import('@supabase/supabase-js');
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');
const {createBatch,claimRun,releaseRun,getRun}=await import('../../lib/visibility/v3/runs-store.ts');
const {enqueueOnDemandBatch}=await import('../../lib/visibility/v3/on-demand.ts');
const {executeRun,completeRun,expireRun,recoverClosedRuns}=await import('../../lib/visibility/v3/worker.ts');
const {GET:dashboard}=await import('../../app/api/dashboard/route.ts');
const {GET:engineStatus}=await import('../../app/api/workspace/engine-status/route.ts');
const {runTick}=await import('../../lib/visibility/v3/tick.ts');
const {promptHash}=await import('../../lib/visibility/v3/hash.ts');
const {okAnswer,okAnalysis}=await import('../../lib/visibility/v3/test-support/pipeline-harness.ts');
const {createSupabaseWebhookStore}=await import('../../lib/visibility/v3/collector/webhook-store.ts');
const {handleBrightDataWebhook}=await import('../../lib/visibility/v3/collector/webhook-handler.ts');
const admin=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD="10000";
const checks=[];
const checked=(name)=>{checks.push(name);console.log('PASS:',name)};
const must=async(q)=>{const r=await q;if(r.error)throw new Error(`${r.error.code}: ${r.error.message}`);return r.data};
// Close only prior disposable fake-vendor runs, so overlapping-tick counts cover this execution.
const oldWorkspaces=await must(admin.from('workspaces').select('id').like('name','LOCAL verification %'));
if(oldWorkspaces.length){
 const oldIds=oldWorkspaces.map(w=>w.id);
 await must(admin.from('visibility_runs').update({status:'failed',error:'superseded_local_test',recovery_after:null,locked_at:null,locked_by:null}).in('workspace_id',oldIds).in('status',['queued','running','analysing','submitted']));
 await must(admin.from('workspaces').update({status:'paused'}).in('id',oldIds));
}
let generated=0;
const deps=defaultDeps({supabase:admin,isApiEngineConfigured:()=>true,isCollectorEngineConfigured:()=>true,
  generateAnswer:async()=>{generated++;await new Promise(r=>setTimeout(r,15));return okAnswer('A neutral skincare answer.',new Date())},
  analyseAnswer:async()=>okAnalysis(),fetchCollectorProgress:async()=>({status:"running",records:null,errors:0,raw:{}}),extraTickJobs:[]});
const accounts=[];
for(const market of ['IN','US']) {
 const email=`scan-${market.toLowerCase()}-${randomUUID()}@example.invalid`,password=randomBytes(24).toString('hex');
 const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});if(error)throw new Error(error.message);
 const ws=(await must(admin.from('workspaces').insert({name:`LOCAL verification ${market}`,slug:`local-${randomUUID()}`,plan:'standard'}).select('id').single())).id;
 await must(admin.from('workspace_members').insert({workspace_id:ws,user_id:data.user.id,role:'owner'}));
 await must(admin.from('brand_profiles').insert({workspace_id:ws,brand_name:market==='IN'?'Dot & Key':'CeraVe',website_url:market==='IN'?'https://www.dotandkey.com':'https://www.cerave.com',primary_industry:'Skincare',market,language:'en'}));
 await must(admin.from('entitlements').insert({workspace_id:ws,plan:'standard',source:'manual',trial_ends_at:new Date(Date.now()+30*86400000).toISOString(),addons:['claude']}));
 const node=(await must(admin.from('kb_nodes').insert({workspace_id:ws,node_type:'category',name:'Skincare'}).select('id').single())).id;
 const prompts=await must(admin.from('kb_prompts').insert(Array.from({length:30},(_,i)=>({workspace_id:ws,kb_node_id:node,prompt_text:`Which gentle skincare brands offer product option ${i+1}?`,is_branded:false}))).select('id,prompt_text'));
 const client=createClient(cfg.API_URL,cfg.ANON_KEY,{auth:{persistSession:false}});
 const login=await client.auth.signInWithPassword({email,password});if(login.error)throw new Error(login.error.message);
 accounts.push({ws,client,prompts,market,token:login.data.session.access_token,userId:data.user.id});
}
for (const [a,b] of [[accounts[0],accounts[1]],[accounts[1],accounts[0]]]) {
 const own=await engineStatus(new Request(`http://localhost/api/workspace/engine-status?workspaceId=${a.ws}`,{headers:{authorization:`Bearer ${a.token}`}}));
 assert.equal(own.status,200);
 const cross=await engineStatus(new Request(`http://localhost/api/workspace/engine-status?workspaceId=${b.ws}`,{headers:{authorization:`Bearer ${a.token}`}}));
 assert.equal(cross.status,200);assert.equal((await cross.json()).roster.market,a.market);
 const bWorkspace=await must(admin.from('workspaces').select('slug').eq('id',b.ws).single());
 const denied=await dashboard(new Request(`http://localhost/api/dashboard?workspaceSlug=${bWorkspace.slug}`,{headers:{authorization:`Bearer ${a.token}`}}));assert.equal(denied.status,404);
 const changed=await a.client.from('brand_profiles').update({brand_name:'Forbidden'}).eq('workspace_id',b.ws).select('workspace_id');assert.ok(changed.error||changed.data.length===0);
 for (const table of ['workspaces','kb_prompts','visibility_runs','visibility_raw_answers','visibility_analyses','visibility_paid_operations','llm_spend_events']) {
  const r=await a.client.from(table).select('*').limit(1);assert.ok(r.error||r.data.length===0,table);
 }
 const r=await a.client.rpc('visibility_v3_flush_operations');assert.ok(r.error);
}
checked('two real Auth users: own workspace access, cross-account reads/writes blocked, service-only tables/RPC denied');
const a=accounts[0];
const [one,two]=await Promise.all([enqueueOnDemandBatch({workspaceId:a.ws,kind:'onboarding'},deps),enqueueOnDemandBatch({workspaceId:a.ws,kind:'onboarding'},deps)]);
console.log("ENQUEUE",JSON.stringify([one,two]));assert.equal([one,two].filter(x=>x.ok).length,1);
const runs=await must(admin.from('visibility_runs').select('*').eq('workspace_id',a.ws));assert.equal(runs.length,4);
checked('simultaneous Run Now requests create one complete four-engine onboarding batch');
const winner=await Promise.all(Array.from({length:12},(_,i)=>claimRun(runs[0].id,`race-${i}`,deps)));assert.equal(winner.filter(Boolean).length,1);
await releaseRun(runs[0].id,{},deps);
checked('12 concurrent database claim attempts produce exactly one lock owner');
const early=defaultDeps({...deps,now:()=>new Date(new Date().toISOString().slice(0,10)+'T01:00:00Z')});
await Promise.all([runTick(early.now(),early),runTick(early.now(),{...early,runnerId:'second-tick'})]);
const after=await must(admin.from('visibility_runs').select('status,delivered_count').eq('workspace_id',a.ws));
assert.equal(after.filter(r=>r.status==='completed').length,4);assert.equal(generated,120);
checked('two overlapping cron ticks complete 30 prompts x four engines without duplicate generation');
const operationRun=runs[0].id;
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='0.05';
const reservations=await Promise.all(Array.from({length:10},(_,i)=>deps.paidJournal.reserve({key:`limit-${randomUUID()}`,workspaceId:a.ws,runId:operationRun,method:'api',ceilingUsd:0.04})));
// Existing fake-vendor accounting already exceeds this deliberately low cap.
assert.equal(reservations.filter(Boolean).length,0);
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='10000';
checked('database reservation gate denies new operations after budget exhaustion');
const jobs=a.prompts.slice(0,3).map(p=>({promptId:p.id,promptText:p.prompt_text,promptHash:promptHash(p.prompt_text),isBranded:false}));
const make=async(method='api',engine='chatgpt')=>(await createBatch({workspaceId:a.ws,kind:'scheduled',engines:[{engine,collectionMethod:method,vendor:method==='browser_collector'?'brightdata':'openai'}],market:'IN',language:'en',scheduledFor:new Date().toISOString().slice(0,10),promptJobs:jobs,runKeyPrefix:`fault:${randomUUID()}`},deps)).runs[0];
const snapshotId='sd_'+randomUUID().replaceAll('-','');
const collector=await make('browser_collector');
await releaseRun(collector.id,{status:'submitted',vendor_job_id:snapshotId},deps);
const failed=await completeRun(collector.id,{...deps,fetchCollectorProgress:async()=>({status:'failed',records:null,errors:1,raw:{}})});
assert.equal(failed.status,'failed');
const fallback=await must(admin.from('visibility_runs').select('*').eq('fallback_of',collector.id));assert.equal(fallback.length,1);assert.equal(fallback[0].collection_method,'api_fallback');
checked('forced collector failure creates one separately labelled API fallback');
const store=createSupabaseWebhookStore(admin);
const eventKey=`snapshot:${randomUUID()}`;
const event=()=>store.insertEvent({vendor:'brightdata',eventKey,payloadBytes:2});
const events=await Promise.all([event(),event(),event()]);assert.equal(events.filter(e=>!e.duplicate).length,1);
await releaseRun(collector.id,{status:'submitted'},deps);
let woke=0; const tasks=[];
const request=()=>new Request('http://localhost/webhook',{method:'POST',headers:{authorization:'Bearer local-test-only'},body:JSON.stringify({snapshot_id:snapshotId})});
const hook={store,hasSecret:()=>true,secret:()=> 'local-test-only',loadCompleteRun:async()=>async()=>{woke++},rateLimit:rateLimitShared,schedule:task=>tasks.push(task())};
const response=await handleBrightDataWebhook(new Request('http://localhost/webhook',{method:'POST',body:'{}'}),hook);assert.equal(response.status,401);
await Promise.all([handleBrightDataWebhook(request(),hook),handleBrightDataWebhook(request(),hook)]);await Promise.all(tasks);assert.equal(woke,1);
checked('real webhook event unique constraint deduplicates concurrent inserts; unsigned webhook denied');
const summary=await deps.monthlySpend(undefined,new Date());
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD=String(summary.totalUsd+0.09);
const concurrent=await Promise.all(Array.from({length:10},()=>deps.paidJournal.reserve({key:`race-budget-${randomUUID()}`,workspaceId:a.ws,runId:operationRun,method:'api',ceilingUsd:0.04})));
assert.equal(concurrent.filter(Boolean).length,2);
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='10000';
checked('10 simultaneous real reservation RPCs admit exactly two calls within available budget');
const recovery=await make();
const sql=(input)=>execFileSync('docker',['exec','-i','supabase_db_scan-v3-supabase','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input,stdio:['pipe','pipe','pipe']});
const countBefore=generated;
try {
 sql(`create or replace function public.scan_test_raw_fault() returns trigger language plpgsql as $$ begin if new.run_id='${recovery.id}'::uuid then raise exception 'local injected raw storage fault'; end if; return new; end $$; create trigger scan_test_raw_fault before insert on visibility_raw_answers for each row execute function public.scan_test_raw_fault();`);
 await executeRun(recovery.id,deps);
 assert.equal((await getRun(recovery.id,deps)).storage_attempt,1);
} finally {sql('drop trigger if exists scan_test_raw_fault on visibility_raw_answers; drop function if exists public.scan_test_raw_fault();');}
await expireRun(recovery.id,deps);
await executeRun(recovery.id,deps);
assert.equal((await getRun(recovery.id,deps)).status,'completed');assert.equal(generated-countBefore,3);
checked('real database raw-write failure recovers journalled answers without buying replacements');
const failedAnalysis=await make();
await executeRun(failedAnalysis.id,{...deps,analyseAnswer:async()=>({...okAnalysis(),status:'error',error:'local simulated analysis fault'})});
const beforeRecovery=generated;
await must(admin.from('visibility_runs').update({recovery_after:new Date(Date.now()-1000).toISOString()}).eq('id',failedAnalysis.id));
await recoverClosedRuns(deps);
assert.equal((await getRun(failedAnalysis.id,deps)).status,'completed');assert.equal(generated,beforeRecovery);
checked('closed analysis-failed run recovers on real SQL storage without regenerating answers');
writeFileSync('dry-run/final-llm-audit/database-results.json',JSON.stringify({at:new Date().toISOString(),environment:'local Supabase; real Postgres/Auth/PostgREST, fake vendors',checks,generated,vendorSpend:0},null,2));
console.log('DONE',checks.length,'database checks');
