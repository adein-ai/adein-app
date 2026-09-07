import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { acknowledgeAlert, ALERTS_LIST_LIMIT, listOpenAlerts } from "./alerts-admin.ts";
import { FakeDb, fakeSupabase } from "./test-support/fake-supabase.ts";

const NOW = new Date("2026-09-07T10:00:00.000Z");

function seed(db: FakeDb, row: Record<string, unknown>) {
  const id = randomUUID();
  db.rows("visibility_alerts").push({
    id,
    workspace_id: null,
    kind: "run_stuck",
    severity: "warning",
    message: "m",
    context: {},
    dedupe_key: null,
    created_at: NOW.toISOString(),
    acknowledged_at: null,
    ...row,
  });
  return id;
}

test("members see only their open workspace alerts; owners and admins also see global ones, newest first", async () => {
  const db = new FakeDb(() => NOW);
  const supabase = fakeSupabase(db);
  const ws = randomUUID();
  const other = randomUUID();
  const own = seed(db, { workspace_id: ws, created_at: "2026-09-07T09:00:00.000Z", kind: "fallback_budget_warning" });
  const global = seed(db, { workspace_id: null, created_at: "2026-09-07T09:30:00.000Z", kind: "canary_drift" });
  seed(db, { workspace_id: other, created_at: "2026-09-07T09:45:00.000Z" });
  seed(db, { workspace_id: ws, created_at: "2026-09-07T08:00:00.000Z", acknowledged_at: "2026-09-07T08:30:00.000Z" });

  const member = await listOpenAlerts({ workspaceId: ws, includeGlobal: false }, supabase);
  assert.deepEqual(member.map((a) => a.id), [own]);
  assert.equal(member[0].kind, "fallback_budget_warning");
  assert.equal(member[0].severity, "warning");
  assert.equal(member[0].acknowledged_at, null);

  const admin = await listOpenAlerts({ workspaceId: ws, includeGlobal: true }, supabase);
  assert.deepEqual(admin.map((a) => a.id), [global, own]);
  assert.equal(admin[0].workspace_id, null);
});

test("listOpenAlerts caps the merged list at 50", async () => {
  const db = new FakeDb(() => NOW);
  const supabase = fakeSupabase(db);
  const ws = randomUUID();
  for (let i = 0; i < 40; i++) seed(db, { workspace_id: ws, created_at: `2026-09-07T09:${String(i).padStart(2, "0")}:00.000Z` });
  for (let i = 0; i < 40; i++) seed(db, { workspace_id: null, created_at: `2026-09-07T08:${String(i).padStart(2, "0")}:00.000Z` });
  const admin = await listOpenAlerts({ workspaceId: ws, includeGlobal: true }, supabase);
  assert.equal(admin.length, ALERTS_LIST_LIMIT);
  assert.equal(ALERTS_LIST_LIMIT, 50);
  // Newest first: all 40 workspace rows (09:xx) precede the global 08:xx rows.
  assert.equal(admin.slice(0, 40).every((a) => a.workspace_id === ws), true);
  assert.equal(admin.slice(40).every((a) => a.workspace_id === null), true);
});

test("acknowledgeAlert honours scope and is idempotent", async () => {
  const db = new FakeDb(() => NOW);
  const supabase = fakeSupabase(db);
  const ws = randomUUID();
  const own = seed(db, { workspace_id: ws });
  const global = seed(db, { workspace_id: null });
  const foreign = seed(db, { workspace_id: randomUUID() });

  assert.equal(await acknowledgeAlert({ alertId: own, workspaceId: ws, includeGlobal: false }, NOW, supabase), "acknowledged");
  assert.equal(db.rows("visibility_alerts").find((r) => r.id === own)?.acknowledged_at, NOW.toISOString());
  assert.equal(await acknowledgeAlert({ alertId: own, workspaceId: ws, includeGlobal: false }, NOW, supabase), "already_acknowledged");

  assert.equal(await acknowledgeAlert({ alertId: global, workspaceId: ws, includeGlobal: false }, NOW, supabase), "forbidden");
  assert.equal(db.rows("visibility_alerts").find((r) => r.id === global)?.acknowledged_at, null);
  assert.equal(await acknowledgeAlert({ alertId: global, workspaceId: ws, includeGlobal: true }, NOW, supabase), "acknowledged");

  assert.equal(await acknowledgeAlert({ alertId: foreign, workspaceId: ws, includeGlobal: true }, NOW, supabase), "forbidden");
  assert.equal(await acknowledgeAlert({ alertId: randomUUID(), workspaceId: ws, includeGlobal: true }, NOW, supabase), "not_found");

  const remaining = await listOpenAlerts({ workspaceId: ws, includeGlobal: true }, supabase);
  assert.deepEqual(remaining, []);
});
