import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
localEnv({vendors:true});
process.env.VISIBILITY_GENERATION_CONCURRENCY='1';process.env.VISIBILITY_ANALYSIS_CONCURRENCY='2';
process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='50';
const {createClient}=await import('@supabase/supabase-js');
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');
const {createBatch,vendorFor}=await import('../../lib/visibility/v3/runs-store.ts');
const {loadWorkspacePrompts}=await import('../../lib/visibility/v3/scheduler.ts');
const {executeRun,completeRun}=await import('../../lib/visibility/v3/worker.ts');
const cfg=localEnv({vendors:true});process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='50';
const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});const deps=defaultDeps({supabase:db,extraTickJobs:[]});
const brands=[JSON.parse(readFileSync('dry-run/scan-v3-verification/live-state.json')).brands.find(b=>b.market==='IN'),JSON.parse(readFileSync('dry-run/scan-v3-verification/minimalist-state.json')).brands[0]];
process.env.VISIBILITY_V3_ENABLED='false';process.env.VISIBILITY_V3_WORKSPACES=brands.map(b=>b.workspaceId).join(',');
const file='dry-run/scan-v3-verification/comparison-state.json';
const state=existsSync(file)?JSON.parse(readFileSync(file)): {createdAt:new Date().toISOString(),brands,hybrid:[]};
const save=()=>writeFileSync(file,JSON.stringify(state,null,2));
const must=async q=>{const r=await q;if(r.error)throw new Error(r.error.message);return r.data};
const action=process.argv[2]??'status';
if(action==='hybrid'){
 const round=Number(process.argv[3]);assert.ok([1,2].includes(round));
 for(const b of brands){
  if(state.hybrid.some(x=>x.brand===b.name&&x.round===round))continue;
  const jobs=await loadWorkspacePrompts(b.workspaceId,'standard',deps);assert.equal(jobs.length,7);
  const engines=['chatgpt','gemini','perplexity','claude'].map(engine=>{const collectionMethod=['chatgpt','gemini'].includes(engine)?'browser_collector':'api';return {engine,collectionMethod,vendor:vendorFor(engine,collectionMethod)};});
  const batch=await createBatch({workspaceId:b.workspaceId,kind:'scheduled',engines,market:'IN',language:'en',scheduledFor:new Date().toISOString().slice(0,10),promptJobs:jobs,runKeyPrefix:`comparison-20260908-full7:r${round}`},deps);
  state.hybrid.push({brand:b.name,workspaceId:b.workspaceId,round,batchId:batch.batchId,runIds:batch.runs.map(r=>r.id)});save();
 }
}
save();
const runIds=state.hybrid.flatMap(x=>x.runIds);
if(['hybrid','poll'].includes(action)&&runIds.length){
 const runs=await must(db.from('visibility_runs').select('*').in('id',runIds).order('created_at'));
 for(const r of runs){if(r.status==='queued')await executeRun(r.id,deps);else if(r.status==='submitted')await completeRun(r.id,deps);}
 await deps.paidJournal.flush();
}
const runs=await must(db.from('visibility_runs').select('id,batch_id,engine,kind,collection_method,status,error,expected_count,delivered_count,vendor_job_id,locked_at,created_at').in('workspace_id',brands.map(b=>b.workspaceId)).order('created_at'));
writeFileSync('dry-run/scan-v3-verification/comparison-runs.json',JSON.stringify(runs,null,2));console.log(JSON.stringify(runs.filter(r=>runIds.includes(r.id)||r.kind==='on_demand').map(r=>({id:r.id,engine:r.engine,kind:r.kind,status:r.status,delivered:r.delivered_count,expected:r.expected_count,error:r.error})),null,2));
