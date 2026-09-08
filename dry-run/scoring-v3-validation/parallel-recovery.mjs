import {readFileSync} from 'node:fs';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
const cfg=localEnv({vendors:true});
const {createClient}=await import('@supabase/supabase-js');
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');
const {expireRun,executeRun}=await import('../../lib/visibility/v3/worker.ts');
const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const deps=defaultDeps({supabase:db,extraTickJobs:[]});
const start=Date.now();
while(Date.now()-start<60*60000){
 const s=JSON.parse(readFileSync('dry-run/scoring-v3-validation/PARALLEL-HYBRID.json','utf8'));
 process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD=String(s.spendCeilingUsd);
 const ids=s.rounds.flatMap(r=>r.runIds);
 const {data:runs,error}=await db.from('visibility_runs').select('id,engine,status,locked_at').in('id',ids);
 if(error)throw Error(error.code);
 await Promise.all((runs??[]).filter(r=>['running','analysing'].includes(r.status)&&!r.locked_at).map(async r=>{
  console.log(JSON.stringify({event:'recover',at:new Date().toISOString(),...r}));
  try{const next=await expireRun(r.id,deps);if(next?.status==='queued')await executeRun(r.id,deps);}catch(e){console.log(e.name);}
 }));
 await deps.paidJournal.flush();
 if(s.rounds.length===3&&s.rounds.every(r=>r.finishedAt))break;
 await new Promise(r=>setTimeout(r,15000));
}
