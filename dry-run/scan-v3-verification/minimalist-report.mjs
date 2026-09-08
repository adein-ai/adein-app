import {readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
import {createClient} from '@supabase/supabase-js';
const cfg=localEnv();const db=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const {loadV3Samples,rowToSample,isVerdictRow}=await import('../../lib/visibility/v3/read-model.ts');
const {aggregateVisibility,aggregateByPlatform}=await import('../../lib/visibility/aggregator.ts');
const brands=[...JSON.parse(readFileSync('dry-run/scan-v3-verification/minimalist-state.json','utf8')).brands,...JSON.parse(readFileSync('dry-run/scan-v3-verification/live-state.json','utf8')).brands.filter(b=>b.market==='IN')];
const now=new Date();const opts={windowDays:28,trackedPlatforms:['chatgpt','gemini','perplexity','claude'],allowSliceScore:true,now};const results=[];
for(const b of brands){
 const data=await loadV3Samples(b.workspaceId,28,{supabase:db,now:()=>now});
 const rows=data.rows.filter(r=>r.run.kind==='onboarding'&&r.raw.collection_method==='api'&&!r.raw.is_branded&&isVerdictRow(r));
 const samples=rows.map(r=>rowToSample(r,data.topicByPromptId.get(r.raw.prompt_id)??'Daily skincare'));
 results.push({brand:b.name,market:b.market,method:'API onboarding only; neutral prompts',overall:aggregateVisibility(samples,opts),engines:opts.trackedPlatforms.map(engine=>{const ss=samples.filter(s=>s.platform===engine);return {engine,score:aggregateByPlatform(samples,engine,opts).score,answers:ss.length,mentions:ss.filter(s=>s.brandMentioned).length,mentionRate:ss.length?100*ss.filter(s=>s.brandMentioned).length/ss.length:null};})});
}
writeFileSync('dry-run/scan-v3-verification/minimalist-score-report.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
