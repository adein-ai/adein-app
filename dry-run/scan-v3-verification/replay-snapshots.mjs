import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
const env=parseEnv(readFileSync('.env.local','utf8'));
process.env.BRIGHT_DATA_API_TOKEN=env.BRIGHT_DATA_API_TOKEN;
const {fetchCollectorSnapshot}=await import('../../lib/visibility/v3/collector/client.ts');
const {recordToAnswer}=await import('../../lib/visibility/v3/collector/ingest.ts');
const results=JSON.parse(readFileSync('dry-run/scan-v3-verification/live-results.json','utf8'));
const checks=[];
for(const run of results.runs.filter(r=>r.method==='browser_collector'&&r.vendorJobId)){
 const records=await fetchCollectorSnapshot(run.vendorJobId);
 assert.ok(records?.length);
 for(const record of records){
  const answer=recordToAnswer(run.engine,record.raw,{market:run.market,language:'en',vendorJobId:run.vendorJobId});
  assert.equal(answer.status,'ok');
  assert.equal(record.raw.country??record.raw.input?.country,run.market);
  checks.push({engine:run.engine,market:run.market,snapshot:run.vendorJobId,status:answer.status,retainedBytes:Buffer.byteLength(JSON.stringify(record.raw))});
 }
}
writeFileSync('dry-run/scan-v3-verification/snapshot-replay-results.json',JSON.stringify({checkedAt:new Date().toISOString(),checks},null,2));
console.log(JSON.stringify(checks,null,2));
