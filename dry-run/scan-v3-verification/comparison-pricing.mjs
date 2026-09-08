import assert from 'node:assert/strict';import {readFileSync,writeFileSync} from 'node:fs';
const report=JSON.parse(readFileSync('dry-run/scan-v3-verification/COMPARISON.json'));
const monthlyPrompts=30,scheduledRefreshes=30/7,runNowCount=4,infrastructurePlanningShare=2.33;
const rows=[];
for(const b of report.results){const api=b.groups.find(g=>g.label==='API only'),hybrid=b.groups.find(g=>g.label==='Hybrid combined');
 assert.ok(api.runStates.length===4&&api.runStates.every(r=>r.status==='completed'&&r.delivered===7),'API incomplete');
 assert.ok(hybrid.runStates.length===8+(hybrid.recoveries?.length??0)&&hybrid.runStates.every(r=>r.status==='completed'&&r.delivered===r.expected),'Hybrid incomplete');
 for(const includeClaude of [false,true]){
  const selected=g=>g.engines.filter(e=>includeClaude||e.engine!=='claude').reduce((s,e)=>s+e.estimatedCostUsd,0);
  const apiPerPrompt=selected(api)/7,hybridPerPrompt=selected(hybrid)/14;
  const monthlyScheduled=hybridPerPrompt*monthlyPrompts*scheduledRefreshes;
  const monthlyRunNow=apiPerPrompt*monthlyPrompts*runNowCount;
  rows.push({brand:b.brand,includeClaude,measuredApiSevenPrompts:selected(api),measuredTwoHybridRounds:selected(hybrid),apiPerPromptAllIncludedEngines:apiPerPrompt,hybridPerPromptAllIncludedEngines:hybridPerPrompt,scheduledMonthlyVendor:monthlyScheduled,fourRunNowMonthlyVendor:monthlyRunNow,scheduledPlusInfrastructure:monthlyScheduled+infrastructurePlanningShare,fullUsageMonthlyProductCost:monthlyScheduled+monthlyRunNow+infrastructurePlanningShare,firstScan30PromptOneTime:apiPerPrompt*monthlyPrompts});
 }
}
writeFileSync('dry-run/scan-v3-verification/COMPARISON-PRICING.json',JSON.stringify({sourceAt:report.at,assumptions:{monthlyPrompts,scheduledRefreshes,runNowCount,infrastructurePlanningShare},rows},null,2));
let md='# Pricing projection from the completed comparison\n\nThese are usage-ledger estimates from the exact tested models and methods, including analysis. They are not reconciled vendor invoices. No model or prompt count was changed to optimize cost.\n\n';
md+='Assumptions: 30 total configured prompts per brand, each refreshed weekly (30/7 cycles per 30-day month); four full 30-prompt API Run Now scans; the prior $2.33/month infrastructure planning allocation at 20 customers. First scan is separate. Payment fees, taxes, support and any costs absent from that allocation are excluded.\n\n';
md+='| Brand | Claude | API test, 7 prompts | Hybrid tests, 2×7 prompts | Monthly scheduled + infrastructure | Monthly with 4 full Run Now scans + infrastructure |\n|---|---|---:|---:|---:|---:|\n';
for(const r of rows)md+=`| ${r.brand} | ${r.includeClaude?'Included, grounded':'Excluded'} | $${r.measuredApiSevenPrompts.toFixed(3)} | $${r.measuredTwoHybridRounds.toFixed(3)} | $${r.scheduledPlusInfrastructure.toFixed(2)} | $${r.fullUsageMonthlyProductCost.toFixed(2)} |\n`;
md+='\nMonthly numbers extrapolate a small sample; answer length/search use vary. Without-Claude rows remove both Claude generation and analysis of its answers. They retain Haiku analysis of other engines, because analysis is still required. Scheduled figures do not include API fallback contingencies.\n\n## Pricing implication\n\nTreat the old $4.21 Standard estimate as unvalidated for full use of the four included API Run Now scans. Compare the no-Run-Now and full-use columns before setting price. A $29 base plan should be evaluated against its actual Run Now usage; the former $9 model-only Claude assumption cannot price the grounded Claude path tested here. No plan or price was changed.\n';
writeFileSync('dry-run/scan-v3-verification/COMPARISON-PRICING.md',md);console.log(JSON.stringify(rows,null,2));
