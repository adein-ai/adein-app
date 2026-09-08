// In-memory stand-in for the Supabase query builder, shared by the v3 unit tests. It covers
// exactly the builder surface the pipeline uses (select / insert / update, eq / in / lt / lte /
// gt / gte / is / like, order / limit, single / maybeSingle) and enforces the unique indexes
// the real migration declares, so duplicate-key behaviour is exercised without a database.
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Row = Record<string, unknown>;

/** Unique indexes from supabase/migrations/20260907120000_visibility_v3_pipeline.sql. */
export const UNIQUE_KEYS: Record<string, string[][]> = {
  visibility_runs: [["workspace_id", "run_key"]],
  visibility_raw_answers: [["run_id", "prompt_hash"]],
  visibility_analyses: [["raw_answer_id", "analysis_version"]],
  visibility_alerts: [["dedupe_key"]],
  visibility_canary_daily: [["canary_date", "engine", "collection_method", "prompt_hash"]],
  // 20260908120000_visibility_published_headlines.sql
  visibility_published_headlines: [["workspace_id", "batch_key"]],
  visibility_headline_verifications: [["workspace_id", "batch_key"]],
};

export class FakeDb {
  tables: Record<string, Row[]> = {};
  constructor(public clock: () => Date) {}
  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

type Scalar = string | number;

export class FakeQuery {
  private op: "select" | "insert" | "update" | "upsert" = "select";
  private conflictKeys: string[] = [];
  private ignoreDuplicates = false;
  private rangeFrom = 0;
  private rangeTo: number | null = null;
  private payload: unknown;
  private filters: Array<(r: Row) => boolean> = [];
  private orderKey: string | null = null;
  private ascending = true;
  private limitN: number | null = null;
  private wantRows = false;
  private mode: "many" | "single" | "maybe" = "many";
  private head = false;

  constructor(private db: FakeDb, private table: string) {}

  select(_cols?: string, opts?: { head?: boolean; count?: string }) {
    this.wantRows = true;
    this.head = Boolean(opts?.head);
    return this;
  }
  insert(p: unknown) {
    this.op = "insert";
    this.payload = p;
    return this;
  }
  update(p: unknown) {
    this.op = "update";
    this.payload = p;
    return this;
  }
  /** Mirrors PostgREST: on a unique-index conflict, ignoreDuplicates writes and returns nothing. */
  upsert(p: unknown, opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.op = "upsert";
    this.payload = p;
    this.conflictKeys = (opts?.onConflict ?? "").split(",").map((k) => k.trim()).filter(Boolean);
    this.ignoreDuplicates = Boolean(opts?.ignoreDuplicates);
    return this;
  }
  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }
  eq(c: string, v: unknown) {
    this.filters.push((r) => r[c] === v);
    return this;
  }
  neq(c: string, v: unknown) {
    this.filters.push((r) => r[c] !== v);
    return this;
  }
  in(c: string, vals: unknown[]) {
    const set = new Set(vals);
    this.filters.push((r) => set.has(r[c]));
    return this;
  }
  lt(c: string, v: Scalar) {
    this.filters.push((r) => r[c] != null && (r[c] as Scalar) < v);
    return this;
  }
  lte(c: string, v: Scalar) {
    this.filters.push((r) => r[c] != null && (r[c] as Scalar) <= v);
    return this;
  }
  gt(c: string, v: Scalar) {
    this.filters.push((r) => r[c] != null && (r[c] as Scalar) > v);
    return this;
  }
  gte(c: string, v: Scalar) {
    this.filters.push((r) => r[c] != null && (r[c] as Scalar) >= v);
    return this;
  }
  is(c: string, v: unknown) {
    this.filters.push((r) => (v === null ? r[c] == null : r[c] === v));
    return this;
  }
  like(c: string, pattern: string) {
    const prefix = pattern.replace(/%$/, "");
    this.filters.push((r) => typeof r[c] === "string" && (r[c] as string).startsWith(prefix));
    return this;
  }
  order(c: string, o?: { ascending?: boolean }) {
    this.orderKey = c;
    this.ascending = o?.ascending !== false;
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }
  then<R>(resolve: (v: unknown) => R, reject?: (e: unknown) => R) {
    return Promise.resolve().then(() => this.exec()).then(resolve, reject);
  }

  private exec() {
    const rows = this.db.rows(this.table);
    const nowIso = this.db.clock().toISOString();
    if (this.op === "upsert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
      const written: Row[] = [];
      for (const p of list) {
        const keys = this.conflictKeys.length > 0 ? this.conflictKeys : (UNIQUE_KEYS[this.table]?.[0] ?? []);
        const existing = keys.length > 0 ? rows.find((r) => keys.every((k) => r[k] === p[k])) : undefined;
        if (existing) {
          if (this.ignoreDuplicates) continue;
          Object.assign(existing, clone(p), { updated_at: nowIso });
          written.push(existing);
          continue;
        }
        const row: Row = { id: randomUUID(), created_at: nowIso, updated_at: nowIso, ...clone(p) };
        rows.push(row);
        written.push(row);
      }
      return this.finish(written);
    }
    if (this.op === "insert") {
      const list = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Row[];
      const inserted: Row[] = [];
      for (const p of list) {
        for (const key of UNIQUE_KEYS[this.table] ?? []) {
          if (key.some((k) => p[k] == null)) continue;
          if ([...rows, ...inserted].some((r) => key.every((k) => r[k] === p[k]))) {
            return { data: null, error: { code: "23505", message: "duplicate key value" } };
          }
        }
        const row: Row = { id: randomUUID(), created_at: nowIso, updated_at: nowIso, ...clone(p) };
        inserted.push(row);
      }
      rows.push(...inserted);
      return this.finish(inserted);
    }
    let matched = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") {
      for (const r of matched) Object.assign(r, clone(this.payload), { updated_at: nowIso });
      return this.finish(matched);
    }
    if (this.orderKey) {
      const k = this.orderKey;
      matched = [...matched].sort((a, b) => {
        const av = String(a[k] ?? "");
        const bv = String(b[k] ?? "");
        return (av < bv ? -1 : av > bv ? 1 : 0) * (this.ascending ? 1 : -1);
      });
    }
    if (this.rangeTo !== null) matched = matched.slice(this.rangeFrom, this.rangeTo + 1);
    if (this.limitN !== null) matched = matched.slice(0, this.limitN);
    return this.finish(matched);
  }

  private finish(list: Row[]) {
    const data = list.map(clone);
    if (this.head) return { data: null, error: null, count: data.length };
    if (this.mode === "single") {
      return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { code: "PGRST116", message: "rows" } };
    }
    if (this.mode === "maybe") return { data: data[0] ?? null, error: null };
    if (!this.wantRows && this.op !== "select") return { data: null, error: null };
    return { data, error: null, count: data.length };
  }
}

export function fakeSupabase(db: FakeDb): SupabaseClient {
  return { from: (table: string) => new FakeQuery(db, table) } as unknown as SupabaseClient;
}
