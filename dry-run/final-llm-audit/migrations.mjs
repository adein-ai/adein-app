import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const container='supabase_db_scan-v3-supabase';
const call=(args,input)=>execFileSync('docker',['exec','-i',container,...args],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const sql=(db,input)=>call(['psql','-X','-U','postgres','-d',db,'-v','ON_ERROR_STOP=1'],input);
const auth=call(['pg_dump','-U','postgres','-d','postgres','--schema-only','--schema=auth','--no-owner','--no-privileges']);
const files=readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort();
const results=[];
for(const mode of ['fresh','upgrade']) {
 const db=`audit_llm_${mode}_${Date.now()}`;
 sql('postgres',`CREATE DATABASE ${db};`);
 sql(db,auth);
 const baseline=mode==='upgrade'?files.slice(0,-4):[];
 for(const f of baseline)sql(db,readFileSync(`supabase/migrations/${f}`,'utf8'));
 if(baseline.length)sql(db,"INSERT INTO public.workspaces(id,name,slug) VALUES ('11111111-1111-4111-8111-111111111111','Audit migration preservation','audit-migration-preservation');");
 for(const f of mode==='upgrade'?files.slice(-4):files)sql(db,readFileSync(`supabase/migrations/${f}`,'utf8'));
 const evidence=sql(db,"SELECT count(*) AS v3_tables FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'visibility_%'; SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'visibility_%' AND NOT rowsecurity;");
 if(baseline.length && !sql(db,"SELECT name FROM public.workspaces WHERE id='11111111-1111-4111-8111-111111111111';").includes('Audit migration preservation')) throw Error('Baseline data lost');
 results.push({mode,database:db,migrations:files.length,baselineMigrations:baseline.length,evidence});
 console.log('PASS',mode,files.length,'migrations');
}
writeFileSync('dry-run/final-llm-audit/migrations.json',JSON.stringify({at:new Date().toISOString(),environment:'isolated local PostgreSQL databases with real local Supabase auth schema; no production access',results},null,2));
