// Local SQL verification, no Supabase connection. Pass an installed PGlite module path as argv[2].
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
const { PGlite } = await import(process.argv[2] ?? '@electric-sql/pglite');
const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table public.workspaces(id uuid primary key);
    create table public.kb_prompts(id uuid primary key);
    create table public.brand_profiles(workspace_id uuid primary key);
    create table public.entitlements(workspace_id uuid primary key);
    create table public.llm_spend_events(id uuid primary key default gen_random_uuid(),workspace_id uuid,
      feature text,cost_estimate numeric(8,5),input_tokens integer,output_tokens integer,cache_read_tokens integer,
      created_at timestamptz default now());
    create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
  `);
  await db.exec(await readFile(new URL('../../supabase/migrations/20260907120000_visibility_v3_pipeline.sql', import.meta.url), 'utf8'));
  const ws=randomUUID(), other=randomUUID(), run=randomUUID(), otherRun=randomUUID();
  await db.query('insert into workspaces(id) values($1),($2)',[ws,other]);
  async function seedRun(id,workspace,key) {
    await db.query(`insert into visibility_runs(id,workspace_id,batch_id,kind,engine,collection_method,market,run_key,scheduled_for,generation_version)
      values($1,$2,$3,'on_demand','gemini','api','IN',$4,current_date,'test')`,[id,workspace,randomUUID(),key]);
  }
  await seedRun(run,ws,'first'); await seedRun(otherRun,other,'second');
  const reserve=async(key,ceiling,method='api',workspace=ws,r=run,global=0.1,fallback=0.1,own=0.05)=>
    (await db.query('select visibility_v3_reserve_operation($1,$2,$3,$4,$5,$6,$7,$8) as value',[key,workspace,r,method,ceiling,global,fallback,own])).rows[0].value;
  const event={stage:'generation',engine:'gemini',model:'test',vendor:'google',inputTokens:1,outputTokens:1,cacheReadTokens:0,searchUnits:0,costUsd:0.01};
  const save=(key,result,e)=>db.query('select visibility_v3_save_operation($1,$2,$3)',[key,JSON.stringify(result),JSON.stringify(e)]);
  const flush=()=>db.query('select visibility_v3_flush_operations()');
  assert.equal((await reserve('one',0.06)).created,true);
  assert.equal(await reserve('two',0.06),null);
  await save('one',{answer:'retained'},event);
  // Fail the export, not the durable result write.
  await db.exec(`create function reject_ledger() returns trigger language plpgsql as $$ begin raise exception 'simulated ledger fault'; end $$;
    create trigger reject_ledger before insert on llm_spend_events for each row execute function reject_ledger();`);
  await assert.rejects(flush());
  assert.equal((await reserve('one',0.06)).result.answer,'retained');
  assert.equal(await reserve('too-much',0.095),null,'unpublished charge still consumes budget');
  await db.exec('drop trigger reject_ledger on llm_spend_events');
  await flush();await flush();
  assert.equal((await db.query('select count(*)::int as n from llm_spend_events')).rows[0].n,1);
  assert.equal((await reserve('two',0.06)).created,true);
  assert.equal((await reserve('one',0.06)).created,false);
  assert.equal((await db.query('select total_usd::float as total from visibility_v3_monthly_spend(date_trunc(\'month\',now()),null)')).rows[0].total,0.07);
  await db.exec('truncate visibility_paid_operations,llm_spend_events');
  assert.equal((await reserve('fallback-a',0.04,'api_fallback')).created,true);
  assert.equal(await reserve('fallback-a2',0.02,'api_fallback'),null);
  assert.equal((await reserve('fallback-b',0.04,'api_fallback',other,otherRun)).created,true);
  assert.equal(await reserve('fallback-b2',0.03,'api_fallback',other,otherRun),null);
  // A collision on the second row rolls back the first row of the INSERT too.
  await assert.rejects(db.query(`insert into visibility_runs(workspace_id,batch_id,kind,engine,collection_method,market,run_key,scheduled_for,generation_version)
    values($1,$2,'on_demand','gemini','api','IN','new',current_date,'test'),
          ($1,$2,'on_demand','gemini','api','IN','first',current_date,'test')`,[ws,randomUUID()]));
  assert.equal((await db.query("select count(*)::int as n from visibility_runs where run_key='new'")).rows[0].n,0);
  for(const role of ['anon','authenticated']) {
    const privileges=await db.query(`select has_table_privilege($1,'visibility_paid_operations','SELECT') as read,
      has_function_privilege($1,'visibility_v3_flush_operations()','EXECUTE') as execute`,[role]);
    assert.equal(privileges.rows[0].read,false);assert.equal(privileges.rows[0].execute,false);
  }
  assert.equal((await db.query("select relrowsecurity from pg_class where oid='visibility_paid_operations'::regclass")).rows[0].relrowsecurity,true);
  console.log('PASS: migration replay, budget reservations, workspace/global fallback caps, durable outcome replay, failed ledger export, idempotent export, monthly aggregate, atomic batch rollback, RLS and privileges.');
} finally { await db.close(); }
