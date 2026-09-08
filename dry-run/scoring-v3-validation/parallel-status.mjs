import {readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
const cfg=localEnv({vendors:true});
const {createClient}=await import('@supabase/supabase-js');
const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const s=JSON.parse(readFileSync('dry-run/scoring-v3-validation/PARALLEL-HYBRID.json','utf8'));
const {data:runs}=await db.from('visibility_runs').select('id,batch_id,engine,status,started_at,completed_at,delivered_count,error,vendor_job_id,locked_at,recovery_attempt,storage_attempt').in('id',s.rounds.flatMap(r=>r.runIds));
const {data:raw}=await db.from('visibility_raw_answers').select('id,run_id,status').in('run_id',runs.map(r=>r.id));
console.log(JSON.stringify(runs.map(r=>({...r,raw:(raw??[]).filter(a=>a.run_id===r.id).length}))));
if(process.argv.includes('progress')){
 const {fetchCollectorProgress}=await import('../../lib/visibility/v3/collector/client.ts');
 for(const r of runs.filter(r=>r.status==='submitted'&&r.vendor_job_id)){const p=await fetchCollectorProgress(r.vendor_job_id);console.log(JSON.stringify({engine:r.engine,runId:r.id,status:p.status,records:p.records,errors:p.errors}));}
}
if(process.argv.includes('diagnose')){
 const {fetchCollectorSnapshot}=await import('../../lib/visibility/v3/collector/client.ts');
 const errors=[];
 for(const r of runs.filter(r=>r.error==='parse'&&r.vendor_job_id)){
  try{const records=await fetchCollectorSnapshot(r.vendor_job_id);errors.push({runId:r.id,engine:r.engine,records:records?.length});}catch(e){errors.push({runId:r.id,engine:r.engine,message:e.message});}
 }
 writeFileSync('dry-run/scoring-v3-validation/PARALLEL-COLLECTOR-DIAGNOSIS.json',JSON.stringify(errors,null,2));console.log(JSON.stringify(errors));
}
