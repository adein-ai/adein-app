import {readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
import {createClient} from '@supabase/supabase-js';
const cfg=localEnv();const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const {loadV3Samples,rowToSample,isVerdictRow}=await import('../../lib/visibility/v3/read-model.ts');
const {aggregateVisibility,aggregateByPlatform}=await import('../../lib/visibility/aggregator.ts');
const state=JSON.parse(readFileSync('dry-run/scan-v3-verification/comparison-state.json'));
const now=new Date();const engines=['chatgpt','gemini','perplexity','claude'];const opts={windowDays:28,trackedPlatforms:engines,allowSliceScore:true,now};const results=[];
const must=async q=>{const r=await q;if(r.error)throw new Error(r.error.message);return r.data};
for(const b of state.brands){
 const data=await loadV3Samples(b.workspaceId,28,{supabase:db,now:()=>now});
 const runs=await must(db.from('visibility_runs').select('*').eq('workspace_id',b.workspaceId));
 const spend=await must(db.from('llm_spend_events').select('operation_key,cost_estimate,stage').eq('workspace_id',b.workspaceId));
 const baseline=runs.filter(r=>b.name==='Dot & Key'?r.batch_id==='54d918b1-7324-4179-96f6-a22d93897ccb':r.kind==='onboarding');
 const sets=[{label:'API only',ids:baseline.map(r=>r.id),expected:24},...[1,2].map(n=>({label:`Hybrid round ${n}`,ids:state.hybrid.filter(x=>x.brand===b.name&&x.round===n).flatMap(x=>x.runIds),expected:24})),{label:'Hybrid combined',ids:state.hybrid.filter(x=>x.brand===b.name).flatMap(x=>x.runIds),expected:48}];
 const groups=[];
 for(const set of sets){
  const recoveries=(state.replacements??[]).filter(r=>r.brand===b.name&&(set.label==='Hybrid combined'||set.label===`Hybrid round ${r.round}`));
  set.ids.push(...recoveries.map(r=>r.runId));
  const superseded=new Set(recoveries.map(r=>r.originalRawId));
  const selectedRuns=runs.filter(r=>set.ids.includes(r.id));const raw=data.rows.filter(r=>set.ids.includes(r.raw.run_id)&&!superseded.has(r.raw.id));
  const neutral=raw.filter(r=>!r.raw.is_branded);const samples=neutral.filter(isVerdictRow).map(r=>rowToSample(r,'Daily skincare'));
  const fallbackRuns=runs.filter(r=>set.ids.includes(r.fallback_of));
  const chargeIds=[...set.ids,...fallbackRuns.map(r=>r.id)];
  const cost=spend.filter(e=>chargeIds.some(id=>e.operation_key?.startsWith(id+':'))).reduce((s,e)=>s+Number(e.cost_estimate),0);
  const fallbackRows=data.rows.filter(r=>fallbackRuns.some(f=>f.id===r.raw.run_id));
  const totals=aggregateVisibility(samples,opts);
  groups.push({label:set.label,recoveries,excludedNeutralAnswers:neutral.filter(r=>!isVerdictRow(r)).map(r=>({engine:r.raw.engine,prompt:r.raw.prompt_text,answerText:r.raw.answer_text,status:r.raw.status,analysis:r.analysis})),expectedNeutralAnswers:set.expected,storedNeutralAnswers:neutral.length,eligibleNeutralAnswers:samples.length,mentions:samples.filter(s=>s.brandMentioned).length,score:totals.score,components:totals.components,estimatedCostUsd:cost,runStates:selectedRuns.map(r=>({id:r.id,engine:r.engine,method:r.collection_method,status:r.status,error:r.error,expected:r.expected_count,delivered:r.delivered_count,snapshot:r.vendor_job_id})),fallbackAnswers:fallbackRows.length,fallbackRunStates:fallbackRuns.map(r=>({engine:r.engine,status:r.status,error:r.error})),engines:engines.map(engine=>{const ss=samples.filter(s=>s.platform===engine);const engineRunIds=selectedRuns.filter(r=>r.engine===engine).map(r=>r.id);const engineCost=spend.filter(e=>engineRunIds.some(id=>e.operation_key?.startsWith(id+':'))).reduce((s,e)=>s+Number(e.cost_estimate),0);return {engine,estimatedCostUsd:engineCost,score:aggregateByPlatform(samples,engine,opts).score,mentions:ss.filter(s=>s.brandMentioned).length,answers:ss.length,expected:set.expected/4};})});
 }
 results.push({brand:b.name,market:b.market,groups});
}
writeFileSync('dry-run/scan-v3-verification/COMPARISON.json',JSON.stringify({at:now.toISOString(),results},null,2));
const table=label=>results.map(b=>{const g=b.groups.find(g=>g.label===label);return `| ${b.brand} | ${g.score??'Pending'} | ${g.mentions}/${g.eligibleNeutralAnswers} | ${g.eligibleNeutralAnswers}/${g.expectedNeutralAnswers} | $${g.estimatedCostUsd.toFixed(4)} | ${g.fallbackAnswers} |`;}).join('\n');
let md=`# Dot & Key vs Minimalist — API and hybrid comparison\n\nUpdated ${now.toISOString()}. India/en, same six neutral skincare prompts plus one brand-specific prompt. All four engines enabled.\n\nAPI baseline: ChatGPT, Gemini, Perplexity and Claude APIs. Hybrid: ChatGPT/Gemini Bright Data, Perplexity API, Claude Batch. Each hybrid round uses all seven prompts, not the scheduler's daily rolling slice.\n\n`;
for(const label of ['API only','Hybrid round 1','Hybrid round 2','Hybrid combined'])md+=`## ${label}\n\n| Brand | Score /100 | Mentions / analysed answers | Analysed / expected neutral answers | Estimated vendor cost | Separate fallback answers |\n|---|---:|---:|---:|---:|---:|\n${table(label)}\n\n`;
for(const b of results){md+=`## ${b.brand}: engine detail\n\n| Mode | Engine | Score /100 | Mentions / analysed | Analysed / expected |\n|---|---|---:|---:|---:|\n`;for(const g of b.groups)for(const e of g.engines)md+=`| ${g.label} | ${e.engine} | ${e.score??'Pending'} | ${e.mentions}/${e.answers} | ${e.answers}/${e.expected} |\n`;md+='\n';}
md+='## Interpretation and limits\n\nScores use the unchanged 50% mention-frequency, 30% reciprocal-position-quality, 20% engine-coverage formula. The combined hybrid score is recomputed from pooled answers, not an average of the two displayed scores. Brand-specific answers and API fallbacks are excluded from the neutral main score; fallback charges remain in costs. Incomplete coverage must not be read as complete brand measurement.\n\nDifferent API and consumer interfaces can use different models and search behaviour; country metadata does not make them identical. Two rounds are a small diagnostic comparison, not market-wide certainty. Scores from the earlier dashboard are not substituted here. Usage-ledger costs are estimates, not reconciled invoices or monthly COGS. Combined cost repeats the two round costs: do not add it again.\n\nOne first-round Dot & Key ChatGPT record contained the interface error "Unable to connect Retry". It was retried through the same browser collector with the same prompt; the original record remains stored, and the recovery is mapped explicitly in COMPARISON.json. Costs include the original attempt and recovery. Detailed run states and errors: COMPARISON.json.\n';
writeFileSync('dry-run/scan-v3-verification/COMPARISON.md',md);
console.log(JSON.stringify(results.map(b=>({brand:b.brand,groups:b.groups.map(g=>({label:g.label,score:g.score,answers:g.eligibleNeutralAnswers,expected:g.expectedNeutralAnswers,states:g.runStates.map(r=>`${r.engine}:${r.status}:${r.error??''}`),cost:g.estimatedCostUsd}))})),null,2));
