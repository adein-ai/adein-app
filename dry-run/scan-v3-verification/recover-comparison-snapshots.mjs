import assert from 'node:assert/strict';import {readFileSync,writeFileSync} from 'node:fs';import {localEnv} from './local-env.mjs';import {createClient} from '@supabase/supabase-js';
const cfg=localEnv({vendors:true});process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='50';process.env.VISIBILITY_ANALYSIS_CONCURRENCY='2';
const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');const {completeRun}=await import('../../lib/visibility/v3/worker.ts');const {fetchCollectorSnapshot}=await import('../../lib/visibility/v3/collector/client.ts');
const state=JSON.parse(readFileSync('dry-run/scan-v3-verification/comparison-state.json'));const {data:runs,error}=await db.from('visibility_runs').select('*').in('id',state.hybrid.flatMap(x=>x.runIds)).eq('status','failed').eq('error','parse');if(error)throw error;
const evidence=[];for(const r of runs){
 const records=await fetchCollectorSnapshot(r.vendor_job_id);assert.equal(records.length,7);assert.equal(new Set(records.map(r=>r.index)).size,7);
 assert.ok(records.every(x=>!x.raw.error&&typeof x.raw.answer_text==='string'&&x.raw.answer_text.length>0));
 evidence.push({runId:r.id,snapshot:r.vendor_job_id,before:r.status,error:r.error,records:records.length,retainedBytes:Buffer.byteLength(JSON.stringify(records))});
 const {error:ue}=await db.from('visibility_runs').update({status:'submitted',completed_at:null}).eq('id',r.id).eq('status','failed').eq('error','parse').is('locked_at',null);if(ue)throw ue;
 const completed=await completeRun(r.id,defaultDeps({supabase:db,extraTickJobs:[],fetchCollectorSnapshot:async()=>records}));
 evidence.at(-1).after=completed.status;evidence.at(-1).delivered=completed.delivered_count;
 console.log(evidence.at(-1));
}
writeFileSync('dry-run/scan-v3-verification/comparison-snapshot-recovery.json',JSON.stringify(evidence,null,2));
