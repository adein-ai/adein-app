/* eslint-disable @typescript-eslint/no-explicit-any -- query-builder fault adapters in isolated tests */
// Regression scenarios from the independently reproduced review findings. No network or paid calls.
// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { makeHarness, seedWorkspace, okAnswer } from './test-support/pipeline-harness.ts';
import { createBatch, getRun, markRun, onboardingState } from './runs-store.ts';
import { executeRun, completeRun, expireRun, recoverClosedRuns } from './worker.ts';
import { promptHash } from './hash.ts';
import { planScheduledBatches } from './scheduler.ts';
import { loadWorkspaceRoster } from './roster.ts';
import { buildCoverage, coverageEngines } from './read-model.ts';

function fault(h: any, shouldFail: (table: string, op: string, payload: any) => boolean) {
  const real = h.deps.supabase;
  const failure: any = new Proxy({}, { get: (_t, p) => p === 'then'
    ? (resolve: any) => Promise.resolve({ data: null, error: { code: '57P01', message: 'test fault' } }).then(resolve)
    : () => failure });
  h.deps.supabase = { from(table: string) {
    const q = real.from(table);
    return new Proxy(q, { get(target, prop) {
      const value = target[prop];
      if (typeof value !== 'function') return value;
      return (...args: any[]) => shouldFail(table, String(prop), args[0]) ? failure : value.apply(target, args);
    }});
  }};
  return () => { h.deps.supabase = real; };
}
async function seed(h: any, method = 'api', kind = 'on_demand', engines = ['gemini']) {
  const ws = seedWorkspace(h.db, { prompts: ['q1', 'q2', 'q3'] });
  const jobs = h.db.rows('kb_prompts').filter((r: any) => r.workspace_id === ws).map((r: any) => ({ promptId: r.id, promptText: r.prompt_text, promptHash: promptHash(r.prompt_text), isBranded: false }));
  const input: any = { workspaceId: ws, kind, engines: engines.map(engine => ({ engine, collectionMethod: method, vendor: method === 'browser_collector' ? 'brightdata' : 'google' })), market: 'IN', language: 'en', scheduledFor: '2026-09-07', promptJobs: jobs, runKeyPrefix: 'probe:' + randomUUID() };
  return { ws, input };
}


import { storeRawAnswers } from "./raw-store";
import { buildNeutralRequest } from "./request-builder";
import { paidOperation, SpendBlockedError } from "./paid-work";

async function partialRun(h: any, attempt: number) {
  const { input, ws } = await seed(h);
  const run = (await createBatch(input, h.deps)).runs[0];
  const job = input.promptJobs[0];
  await storeRawAnswers([{ run, job, request: buildNeutralRequest({ engine: run.engine, promptText: job.promptText, market: 'IN', language: 'en' }), answer: okAnswer('saved', h.clock.now) }],h.deps);
  await markRun(run.id,{status:'running',attempt},h.deps);
  return { run, ws };
}

test('R5-L1: storage retries never steal generation attempts; missing prompts are actually asked', async () => {
  const h=makeHarness(); const {run}=await partialRun(h,1);
  for(let i=0;i<2;i++) {
    let once=false;
    const restore=fault(h,(t,op)=>t==='visibility_raw_answers' && op==='select' && !once && (once=true));
    const after=await expireRun(run.id,h.deps); restore();
    assert.equal(after?.attempt,1); assert.equal(after?.storage_attempt,i+1);
  }
  assert.equal((await expireRun(run.id,h.deps))?.status,'queued');
  const done=await executeRun(run.id,h.deps);
  assert.equal(done?.status,'completed'); assert.equal(done?.delivered_count,3);
  assert.equal(h.calls.filter(c=>c.startsWith('generate:')).length,2);
});

test('R5-L1: exhausted generation attempts cannot close missing prompts as completed', async () => {
  const h=makeHarness(); const {run}=await partialRun(h,3);
  let once=false;
  const restore=fault(h,(t,op)=>t==='visibility_raw_answers' && op==='select' && !once && (once=true));
  const faulted=await expireRun(run.id,h.deps); restore();
  assert.equal(faulted?.status,'running'); assert.equal(faulted?.storage_attempt,1);
  const done=await expireRun(run.id,h.deps);
  assert.equal(done?.status,'partial'); assert.equal(done?.error,'incomplete');
  assert.equal(done?.delivered_count,1); assert.equal(done?.error_count,2);
});

test('R5-L2: restore profile, recover closed paid answers, then consume first-scan eligibility', async () => {
  const h=makeHarness(); const {input,ws}=await seed(h,'browser_collector','onboarding');
  const run=(await createBatch(input,h.deps)).runs[0]; await executeRun(run.id,h.deps);
  const profiles=h.db.rows('brand_profiles'); const profile=profiles.splice(profiles.findIndex(r=>r.workspace_id===ws),1)[0];
  const failed=await completeRun(run.id,h.deps);
  assert.equal(failed?.error,'no_brand_profile'); assert.equal(failed?.delivered_count,3);
  assert.equal((await onboardingState(ws,h.deps)).completed,false);
  profiles.push(profile); h.clock.now=new Date(h.clock.now.getTime()+360_000);
  assert.equal(await recoverClosedRuns(h.deps),1);
  assert.equal(h.db.rows('visibility_analyses').length,3);
  assert.equal((await onboardingState(ws,h.deps)).completed,true);
  assert.equal(h.calls.filter(c=>c.startsWith('trigger:')).length,1);
  assert.equal(h.calls.filter(c=>c.startsWith('generate:')).length,0);
});

test('R5-L3: storage closure reconciles readable raw counts, then recovers analyses', async () => {
  const h=makeHarness(); const {input}=await seed(h,'browser_collector');
  const run=(await createBatch(input,h.deps)).runs[0]; await executeRun(run.id,h.deps);
  const restore=fault(h,(t,op)=>t==='visibility_analyses' && op==='select');
  await completeRun(run.id,h.deps); await expireRun(run.id,h.deps);
  const closed=await expireRun(run.id,h.deps); restore();
  assert.equal(closed?.status,'failed'); assert.equal(closed?.error,'storage'); assert.equal(closed?.delivered_count,3);
  h.clock.now=new Date(h.clock.now.getTime()+360_000);
  await recoverClosedRuns(h.deps);
  assert.equal((await getRun(run.id,h.deps))?.status,'completed');
  assert.equal(h.db.rows('visibility_analyses').length,3);
});

test('R5-L5: missing profile during inline recovery is not blamed on vendor deadline', async()=>{
  const h=makeHarness(); const {run,ws}=await partialRun(h,3);
  const profiles=h.db.rows('brand_profiles'); profiles.splice(profiles.findIndex(r=>r.workspace_id===ws),1);
  const closed=await expireRun(run.id,h.deps);
  assert.equal(closed?.error,'no_brand_profile'); assert.equal(closed?.delivered_count,1);
});

test('C1: journal replays the purchased vendor ID after both run-update attempts fail', async()=>{
  const h=makeHarness(); const {input}=await seed(h,'browser_collector');
  const run=(await createBatch(input,h.deps)).runs[0]; let failures=0;
  const restore=fault(h,(t,op,p)=>t==='visibility_runs' && op==='update' && Boolean(p.vendor_job_id) && ++failures<=2);
  await executeRun(run.id,h.deps); restore();
  const resumed=await expireRun(run.id,h.deps);
  assert.equal(resumed?.status,'submitted'); assert.equal(resumed?.vendor_job_id,'sd_testjob0001');
  assert.equal(h.calls.filter(c=>c.startsWith('trigger:')).length,1);
  assert.equal(h.calls.filter(c=>c.startsWith('generate:')).length,0);
});

test('C1: uncertain submission retains reservation and never blindly repurchases', async()=>{
  let triggers=0; const h=makeHarness({overrides:{triggerCollectorJob:async()=>{triggers++;throw new Error('lost response');}}});
  const {input}=await seed(h,'browser_collector'); const run=(await createBatch(input,h.deps)).runs[0];
  await executeRun(run.id,h.deps); await expireRun(run.id,h.deps);
  assert.equal(triggers,1); assert.equal(h.db.rows('visibility_runs').length,1);
  assert.equal(h.db.rows('visibility_alerts').filter(a=>a.kind==='paid_operation_uncertain').length,1);
});

test('C2: retain lock until started calls settle; recovery uses the paid journal instead of generating twice', async()=>{
  const h=makeHarness(); const {input}=await seed(h); const run=(await createBatch(input,h.deps)).runs[0];
  let unblock!:()=>void, started!:()=>void; const gate=new Promise<void>(r=>unblock=r); const entered=new Promise<void>(r=>started=r);
  let calls=0;
  h.deps.generateAnswer=async request=>{ calls++; if(request.promptText==='q3'){started();await gate;} return okAnswer(request.promptText,h.clock.now); };
  let failed=false;
  const restore=fault(h,(t,op,p)=>t==='visibility_raw_answers' && op==='insert' && p.prompt_text==='q2' && !failed && (failed=true));
  const pending=executeRun(run.id,h.deps); await entered; await new Promise(r=>setImmediate(r));
  assert.notEqual((await getRun(run.id,h.deps))?.locked_at,null);
  assert.equal((await expireRun(run.id,h.deps))?.status,'running');
  unblock(); await pending; restore();
  await expireRun(run.id,h.deps); const done=await executeRun(run.id,h.deps);
  assert.equal(done?.status,'completed'); assert.equal(calls,3);
  assert.equal(h.spend.filter(e=>e.stage==='generation').length,3);
});

test('C3: failed ledger export remains replayable and flush is idempotent after run completion', async()=>{
  const h=makeHarness({overrides:{recordSpend:async()=>false}}); const {input}=await seed(h); const run=(await createBatch(input,h.deps)).runs[0];
  assert.equal((await executeRun(run.id,h.deps))?.status,'completed');
  assert.equal(h.spend.length,0); assert.ok(h.db.rows('visibility_alerts').some(a=>a.kind==='spend_accounting_pending'));
  h.deps.recordSpend=async e=>{h.spend.push(e);return true;};
  await h.deps.paidJournal.flush(); const n=h.spend.length; await h.deps.paidJournal.flush();
  assert.equal(n,6); assert.equal(h.spend.length,n); assert.equal(h.calls.filter(c=>c.startsWith('generate:')).length,3);
});

test('C4: collision in second engine rolls back the whole attempted batch', async()=>{
  const h=makeHarness(); const {input}=await seed(h,'api','scheduled',['chatgpt','gemini']);
  await createBatch({...input,engines:input.engines.slice(1)},h.deps);
  const collision=await createBatch(input,h.deps);
  assert.equal(collision.runs.length,0); assert.equal(h.db.rows('visibility_runs').length,1);
  assert.equal(h.db.rows('visibility_runs')[0].engine,'gemini');
});

test('C4: failed atomic insert leaves scheduling eligible for retry', async()=>{
  const h=makeHarness(); const {input,ws}=await seed(h,'api','scheduled',['chatgpt','gemini']);
  const restore=fault(h,(t,op)=>t==='visibility_runs' && op==='insert');
  await assert.rejects(createBatch(input,h.deps)); restore();
  assert.equal(h.db.rows('visibility_runs').length,0);
  const old=process.env.VISIBILITY_V3_ENABLED; process.env.VISIBILITY_V3_ENABLED='true';
  try { assert.ok((await planScheduledBatches(h.clock.now,h.deps)).some(p=>p.workspaceId===ws)); }
  finally { if(old===undefined)delete process.env.VISIBILITY_V3_ENABLED;else process.env.VISIBILITY_V3_ENABLED=old; }
});

test('C5: disabled included engine remains in contractual coverage', async()=>{
  const h=makeHarness({overrides:{getWorkspacePlan:async()=> 'standard'}}); const {ws}=await seed(h);
  const old=process.env.VISIBILITY_ENGINE_DISABLED; process.env.VISIBILITY_ENGINE_DISABLED='gemini';
  try {
    const roster=await loadWorkspaceRoster(ws,h.deps);
    assert.ok(!roster.entitledEngines.includes('gemini'));
    assert.equal(buildCoverage({rows:[],entitledEngines:coverageEngines(roster),prompts:{unbranded:30,branded:0},plan:'standard',windowDays:28}).expected,360);
  } finally {if(old===undefined)delete process.env.VISIBILITY_ENGINE_DISABLED;else process.env.VISIBILITY_ENGINE_DISABLED=old;}
});

test('C6: concurrent paid operations reserve remaining budget before dispatch', async()=>{
  const h=makeHarness(); const {input}=await seed(h); const run=(await createBatch(input,h.deps)).runs[0];
  const old=process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD; process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD='1';
  let unblock!:()=>void, started!:()=>void;const gate=new Promise<void>(r=>unblock=r), entered=new Promise<void>(r=>started=r);
  let calls=0; const event=()=>({workspaceId:run.workspace_id,feature:'visibility_v3' as const,stage:'generation' as const,engine:run.engine,model:null,vendor:null,collectionMethod:run.collection_method,runId:run.id,inputTokens:0,outputTokens:0,cacheReadTokens:0,searchUnits:0,costUsd:0.1});
  try{
    const first=paidOperation(run,'one',0.6,'api',async()=>{calls++;started();await gate;return 'one';},event,h.deps);
    await entered;
    await assert.rejects(paidOperation(run,'two',0.6,'api',async()=>{calls++;return 'two';},event,h.deps),SpendBlockedError);
    unblock();await first;
    await paidOperation(run,'two',0.6,'api',async()=>{calls++;return 'two';},event,h.deps);
    assert.equal(calls,2);
  }finally{unblock();if(old===undefined)delete process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD;else process.env.VISIBILITY_MONTHLY_SPEND_GUARD_USD=old;}
});

test('Analysis-only recovery replaces a failed analysis without regenerating answers',async()=>{
  const h=makeHarness();const good=h.deps.analyseAnswer;h.deps.analyseAnswer=async()=>{throw new Error('temporary');};
  const {input}=await seed(h);const run=(await createBatch(input,h.deps)).runs[0];
  await executeRun(run.id,h.deps); assert.equal((await getRun(run.id,h.deps))?.error,'analysis_pending');
  h.deps.analyseAnswer=good;h.clock.now=new Date(h.clock.now.getTime()+360_000);
  await recoverClosedRuns(h.deps);
  assert.equal(h.db.rows('visibility_analyses').length,3);
  assert.ok(h.db.rows('visibility_analyses').every(a=>a.status==='ok' && a.error===null));
  assert.equal(h.calls.filter(c=>c.startsWith('generate:')).length,3);
});


test('S1: entitlement storage failure blocks active access and the central paid capability gate',async()=>{
  const {getWorkspaceAccess,requireEntitlement}=await import('../../billing/entitlements');
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,fetch=globalThis.fetch;
  process.env.SUPABASE_URL='https://review.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='review-only-placeholder';
  let calls=0;globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({code:'57P01',message:'test fault'}),{status:400,headers:{'content-type':'application/json'}});};
  try{
    const access=await getWorkspaceAccess(randomUUID());assert.equal(access.active,false);assert.equal(access.enforcementAvailable,false);
    assert.equal((await requireEntitlement(randomUUID(),'run_on_demand'))?.error,'subscription_required');
    assert.equal(calls,2);
  }finally{globalThis.fetch=fetch;if(url===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=url;if(key===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=key;}
});
