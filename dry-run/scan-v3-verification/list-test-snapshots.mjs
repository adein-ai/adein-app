import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
const env=parseEnv(readFileSync('.env.local','utf8'));
const rows=[];
for(const dataset of ['gd_mbz66arm2mf9cu856y','gd_m7aof0k82r803d5bjm']){
 const r=await fetch(`https://api.brightdata.com/datasets/v3/snapshots?dataset_id=${dataset}`,{headers:{Authorization:`Bearer ${env.BRIGHT_DATA_API_TOKEN}`}});
 if(!r.ok){rows.push({dataset,status:r.status});continue;}
 const data=await r.json();rows.push({dataset,data:Array.isArray(data)?data.slice(0,12):data});
}
writeFileSync('dry-run/scan-v3-verification/vendor-snapshot-list.json',JSON.stringify(rows,null,2));
console.log(JSON.stringify(rows,null,2));
