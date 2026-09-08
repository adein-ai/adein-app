import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
const env=parseEnv(readFileSync('.env.local','utf8'));
const result=JSON.parse(readFileSync('dry-run/scan-v3-verification/live-results.json','utf8'));
const meta=[];
for(const run of result.runs.filter(r=>r.method==='browser_collector'&&r.vendorJobId)){
 const response=await fetch(`https://api.brightdata.com/datasets/v3/snapshot/${encodeURIComponent(run.vendorJobId)}?format=json`,{headers:{Authorization:`Bearer ${env.BRIGHT_DATA_API_TOKEN}`}});
 if(!response.ok){meta.push({engine:run.engine,market:run.market,status:response.status});continue;}
 const records=await response.json();
 for(const r of Array.isArray(records)?records:[records])meta.push({engine:run.engine,market:run.market,snapshot:run.vendorJobId,country:r.country??null,inputCountry:r.input?.country??null,fields:Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Buffer.byteLength(JSON.stringify(v))]))});
}
writeFileSync('dry-run/scan-v3-verification/snapshot-metadata.json',JSON.stringify(meta,null,2));
console.log(JSON.stringify(meta,null,2));
