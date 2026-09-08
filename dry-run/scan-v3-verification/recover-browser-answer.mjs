import assert from 'node:assert/strict';import {readFileSync,writeFileSync} from 'node:fs';import {localEnv} from './local-env.mjs';import {createClient} from '@supabase/supabase-js';
const cfg=localEnv({vendors:true});process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='50';process.env.VISIBILITY_FALLBACK_BUDGET_GLOBAL_USD='0';process.env.VISIBILITY_FALLBACK_BUDGET_WORKSPACE_USD='0';
const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');const {createBatch}=await import('../../lib/visibility/v3/runs-store.ts');const {executeRun,completeRun}=await import('../../lib/visibility/v3/worker.ts');
const deps=defaultDeps({supabase:db,extraTickJobs:[]});const file='dry-run/scan-v3-verification/comparison-state.json';const state=JSON.parse(readFileSync(file));
let recovery=state.replacements?.[0];
if(!recovery){
 const originalRawId='092018de-9343-44c1-96c0-a696138a75f9';const {data:raw,error}=await db.from('visibility_raw_answers').select('workspace_id,prompt_id,prompt_text,prompt_hash,is_branded').eq('id',originalRawId).single();if(error)throw error;
 const batch=await createBatch({workspaceId:raw.workspace_id,kind:'scheduled',engines:[{engine:'chatgpt',collectionMethod:'browser_collector',vendor:'brightdata'}],market:'IN',language:'en',scheduledFor:new Date().toISOString().slice(0,10),promptJobs:[{promptId:raw.prompt_id,promptText:raw.prompt_text,promptHash:raw.prompt_hash,isBranded:raw.is_branded}],runKeyPrefix:'comparison-20260908:r1-dot-chatgpt-connection-recovery'},deps);
 assert.equal(batch.runs.length,1);recovery={brand:'Dot & Key',round:1,originalRawId,runId:batch.runs[0].id,reason:'Original browser result was Unable to connect Retry; replacement is the same prompt through the same browser collector, not an API fallback.'};state.replacements=[recovery];writeFileSync(file,JSON.stringify(state,null,2));
}
const {data:r,error}=await db.from('visibility_runs').select('status').eq('id',recovery.runId).single();if(error)throw error;
if(r.status==='queued')await executeRun(recovery.runId,deps);else if(r.status==='submitted')await completeRun(recovery.runId,deps);
const {data:after}=await db.from('visibility_runs').select('status,error,delivered_count,vendor_job_id').eq('id',recovery.runId).single();console.log(after);
