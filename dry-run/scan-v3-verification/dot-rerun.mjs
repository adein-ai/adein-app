import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
const cfg=localEnv({vendors:true});
process.env.VISIBILITY_GENERATION_CONCURRENCY='1';
process.env.VISIBILITY_ANALYSIS_CONCURRENCY='2';
for(const k of ['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','PERPLEXITY_API_KEY','BRIGHT_DATA_API_TOKEN'])if(!process.env[k])throw new Error(`${k} is unavailable`);
const {createClient}=await import('@supabase/supabase-js');
const {defaultDeps}=await import('../../lib/visibility/v3/deps.ts');
const {enqueueOnDemandBatch}=await import('../../lib/visibility/v3/on-demand.ts');
const {executeRun,completeRun,expireRun}=await import('../../lib/visibility/v3/worker.ts');
const {createScheduledBatches}=await import('../../lib/visibility/v3/scheduler.ts');
const {loadV3Samples}=await import('../../lib/visibility/v3/read-model.ts');
const admin=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const deps=defaultDeps({supabase:admin,extraTickJobs:[]});
const must=async(q)=>{const r=await q;if(r.error)throw new Error(`${r.error.code}: ${r.error.message}`);return r.data};
const file='dry-run/scan-v3-verification/live-state.json';
const state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{createdAt:new Date().toISOString(),environment:'local Supabase with real vendors',brands:[],rounds:[]};
const save=()=>writeFileSync(file,JSON.stringify(state,null,2));
if(!state.brands.length){
 const neutral=['Which brands offer a lightweight daily facial sunscreen?','Which brands sell a fragrance-free face moisturiser?','Which brands offer a gentle daily facial cleanser?','Which skincare brands offer good value for a simple daily routine?','Which brands offer a lightweight moisturiser for oily skin?','Which skincare brands offer products that are easy to buy locally?'];
 for(const [name,market,website] of [['Dot & Key','IN','https://www.dotandkey.com'],['CeraVe','US','https://www.cerave.com']]){
  const email=`scan-live-${market.toLowerCase()}-${randomUUID()}@example.invalid`;
  const {data,error}=await admin.auth.admin.createUser({email,password:randomBytes(32).toString('hex'),email_confirm:true});if(error)throw new Error(error.message);
  const slug=`scan-test-${market.toLowerCase()}-${randomUUID().slice(0,8)}`;
  const ws=(await must(admin.from('workspaces').insert({name,slug,plan:'standard',metadata:{local_scan_verification:true}}).select('id').single())).id;
  await must(admin.from('workspace_members').insert({workspace_id:ws,user_id:data.user.id,role:'owner'}));
  await must(admin.from('brand_profiles').insert({workspace_id:ws,brand_name:name,website_url:website,primary_industry:'Skincare',market,language:'en'}));
  await must(admin.from('entitlements').insert({workspace_id:ws,plan:'standard',source:'manual',trial_ends_at:new Date(Date.now()+30*86400000).toISOString(),addons:['claude']}));
  await must(admin.from('onboarding_states').insert({workspace_id:ws,current_step:6,completed_at:new Date().toISOString(),payload:{}}));
  const node=(await must(admin.from('kb_nodes').insert({workspace_id:ws,node_type:'category',name:'Daily skincare'}).select('id').single())).id;
  const prompts=[...neutral,`What are the strengths and limitations of ${name} skincare products?`];
  await must(admin.from('kb_prompts').insert(prompts.map((prompt_text,i)=>({workspace_id:ws,kb_node_id:node,prompt_text,is_branded:i===6}))));
  state.brands.push({name,market,language:'en',workspaceId:ws,userId:data.user.id,email,slug,prompts});save();
 }
}
process.env.VISIBILITY_V3_ENABLED='false';process.env.VISIBILITY_V3_WORKSPACES=state.brands.map(b=>b.workspaceId).join(',');
const ids=state.brands.filter(b=>b.market==='IN').map(b=>b.workspaceId);
const runs=()=>must(admin.from('visibility_runs').select('*').in('workspace_id',ids).order('created_at'));
const action=process.argv[2]??'status';
if(action==='onboarding'){
 for(const b of state.brands){
  const r=await enqueueOnDemandBatch({workspaceId:b.workspaceId,kind:'onboarding'},deps);
  if(!r.ok&&r.reason!=='duplicate')throw new Error(`Onboarding ${b.market}: ${r.reason}`);
 }
}
if(action==='run-now'){
 const b=state.brands.find(b=>b.market==='IN');
 const r=await enqueueOnDemandBatch({workspaceId:b.workspaceId,kind:'on_demand',requestedBy:b.userId},deps);
 assert.equal(r.ok,true,JSON.stringify(r));
 console.log('RUN NOW',r);
}
if(action==='scheduled'){
 const round=Number(process.argv[3]??1);assert.ok(round>=1&&round<=3);
 const day=new Date(state.createdAt);day.setUTCDate(day.getUTCDate()+round-1);day.setUTCHours(6,0,0,0);
 const result=await createScheduledBatches(day,deps);
 assert.equal(result.spendGuardBlocked,false);
 if(!state.rounds.some(r=>r.number===round))state.rounds.push({number:round,scheduledDay:day.toISOString().slice(0,10),batches:result.batches,runs:result.runs.length});
 save();console.log('SCHEDULED',round,result.runs.map(r=>({engine:r.engine,method:r.collection_method,market:r.market,prompts:r.expected_count})));
}
if(['onboarding','scheduled','poll','run-now','complete-only'].includes(action)){
 for(const run of await runs()){
  if(run.status==='queued'&&action!=='complete-only')await executeRun(run.id,deps);
  else if(run.status==='submitted')await completeRun(run.id,deps);
  else if(action!=='complete-only'&&['running','analysing'].includes(run.status)&&!run.locked_at)await expireRun(run.id,deps);
 }
 await deps.paidJournal.flush();
}
const current=await runs();
const raw=await must(admin.from('visibility_raw_answers').select('id,workspace_id,engine,collection_method,market,status,model,search_mode,cost_usd,error,answer_text,generated_at').in('workspace_id',ids));
const spend=await must(admin.from('llm_spend_events').select('workspace_id,engine,collection_method,stage,cost_estimate,operation_key').in('workspace_id',ids));
const pending=await must(admin.from('visibility_paid_operations').select('state,ceiling_usd,cost_usd,workspace_id').in('workspace_id',ids).neq('state','published'));
const summary={at:new Date().toISOString(),runs:current.map(r=>({id:r.id,workspace:r.workspace_id,engine:r.engine,market:r.market,kind:r.kind,method:r.collection_method,status:r.status,error:r.error,expected:r.expected_count,delivered:r.delivered_count,vendorJobId:r.vendor_job_id})),answers:raw.length,estimatedSpendUsd:spend.reduce((s,e)=>s+Number(e.cost_estimate),0),unpublishedOperations:pending,spendByEngine:Object.fromEntries([...new Set(spend.map(x=>x.engine))].map(engine=>[engine,spend.filter(x=>x.engine===engine).reduce((s,e)=>s+Number(e.cost_estimate),0)])),rawErrors:raw.filter(r=>r.status==='error').map(({engine,market,error})=>({engine,market,error})),samples:[]};
for(const b of state.brands){const data=await loadV3Samples(b.workspaceId,30,deps);summary.samples.push({brand:b.name,market:b.market,discovery:data.samples.length,brandBattle:data.brandBattle.length});}
writeFileSync('dry-run/scan-v3-verification/dot-rerun-results.json',JSON.stringify(summary,null,2));
writeFileSync('dry-run/scan-v3-verification/dot-rerun-answers.json',JSON.stringify(raw,null,2));
console.log(JSON.stringify({action,answers:summary.answers,estimatedSpendUsd:summary.estimatedSpendUsd,states:summary.runs.map(r=>`${r.market}:${r.engine}:${r.kind}:${r.status}:${r.error??''}`),errors:summary.rawErrors},null,2));
