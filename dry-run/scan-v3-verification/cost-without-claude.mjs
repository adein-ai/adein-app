import {readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
import {createClient} from '@supabase/supabase-js';
const cfg=localEnv();const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const state=JSON.parse(readFileSync('dry-run/scan-v3-verification/live-state.json','utf8'));
const result=[];
for(const b of state.brands){
 const {data:runs,error:re}=await db.from('visibility_runs').select('id,engine,kind,collection_method,expected_count,status,created_at').eq('workspace_id',b.workspaceId);if(re)throw re;
 const {data:events,error:ee}=await db.from('llm_spend_events').select('engine,stage,collection_method,cost_estimate,operation_key').eq('workspace_id',b.workspaceId);if(ee)throw ee;
 const byId=new Map(runs.map(r=>[r.id,r]));const groups={};let unknown=0;
 for(const e of events){const run=byId.get(e.operation_key?.slice(0,36));if(!run){unknown++;continue;}
 const k=[run.engine,run.kind,run.collection_method].join('|');const g=groups[k]??={engine:run.engine,kind:run.kind,method:run.collection_method,generation:0,analysis:0,events:0};g[e.stage==='analysis'?'analysis':'generation']+=Number(e.cost_estimate);g.events++;
 }
 const scheduledRates={};
 for(const engine of ['chatgpt','gemini','perplexity']){
  const candidates=runs.filter(r=>r.engine===engine&&r.kind==='scheduled'&&r.collection_method!=='api_fallback'&&r.status==='completed').sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const latest=candidates[0];
  scheduledRates[engine]=events.filter(e=>e.operation_key?.startsWith(latest.id+':')).reduce((s,e)=>s+Number(e.cost_estimate),0)/latest.expected_count;
 }
 const apiRuns=runs.filter(r=>r.engine!=='claude'&&r.collection_method==='api'&&r.kind===(b.market==='US'?'on_demand':'onboarding'));
 const apiBundleCost=events.filter(e=>apiRuns.some(r=>e.operation_key?.startsWith(r.id+':'))).reduce((s,e)=>s+Number(e.cost_estimate),0)/7;
 const monthlyScheduled30Prompts=Object.values(scheduledRates).reduce((a,b)=>a+b,0)*30*30/7;
 const monthlyFourFullRunNow30Prompts=apiBundleCost*30*4;
 const total=events.reduce((s,e)=>s+Number(e.cost_estimate),0);
 const claude=Object.values(groups).filter(g=>g.engine==='claude').reduce((s,g)=>s+g.generation+g.analysis,0);
 result.push({scheduledRates,apiBundleCost,monthlyScheduled30Prompts,monthlyFourFullRunNow30Prompts,monthlyWithOldInfrastructureShare:monthlyScheduled30Prompts+monthlyFourFullRunNow30Prompts+2.33,brand:b.name,market:b.market,total,claudeIncludingAnalysis:claude,withoutClaude:total-claude,unattributedEvents:unknown,groups:Object.values(groups)});
}
writeFileSync('dry-run/scan-v3-verification/cost-without-claude.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
