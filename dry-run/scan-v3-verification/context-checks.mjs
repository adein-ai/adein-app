import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {localEnv} from './local-env.mjs';
localEnv();
const state=JSON.parse(readFileSync('dry-run/scan-v3-verification/live-state.json','utf8'));
process.env.VISIBILITY_V3_ENABLED='false';
process.env.VISIBILITY_V3_WORKSPACES=state.brands.map(b=>b.workspaceId).join(',');
const {loadWorkspaceContext}=await import('../../lib/workspace-data.ts');
const result=[];
for(const b of state.brands){
 const c=await loadWorkspaceContext(b.workspaceId,{windowDays:7,minWindowDays:7,includeAnswerText:true});
 assert.equal(c.brandName,b.name);assert.ok(c.samples.length>0);
 result.push({brand:b.name,market:b.market,samples:c.samples.length});
}
process.env.VISIBILITY_V3_WORKSPACES='';
const legacy=await loadWorkspaceContext(state.brands[0].workspaceId,{windowDays:7,minWindowDays:7});
assert.equal(legacy.samples.length,0);
writeFileSync('dry-run/scan-v3-verification/context-results.json',JSON.stringify({at:new Date().toISOString(),result,disabledV3DoesNotReadV3:true},null,2));
console.log(result);
