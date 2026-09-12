// Read side of the dry-run command center. Every query runs as service role and is scoped by
// the operator, never by a customer session. Missing v3/admin tables (pre-migration) render as
// empty sections with a notice rather than a crash.
import type { SupabaseClient } from "@supabase/supabase-js";
import { CAMPAIGN_SETTING_KEY } from "@/lib/visibility/v3/admin-controls";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { ENGINE_LABELS, type EngineId } from "@/lib/visibility/v3/constants";

export interface CampaignState {
  paused: boolean;
  startedAt: string | null;
  tableMissing: boolean;
}

export interface BrandOverview {
  workspaceId: string;
  slug: string;
  brandName: string;
  market: string;
  v3Enabled: boolean;
  paused: boolean;
  capUsd: number | null;
  capSince: string | null;
  spendUsd: number;
  spendByEngine: Record<string, number>;
  heldUsd: number;
  openReservations: number;
  runsTotal: number;
  runsOpen: number;
  lastRunAt: string | null;
  lastScanCostUsd: number | null;
  /** Latest scheduled_for day among this brand's scheduled runs. */
  lastScheduledDay: string | null;
  /** Human text for when the scheduler will next plan this brand. */
  nextScan: string;
}

export interface AlertLite {
  id: string;
  workspace_id: string | null;
  kind: string;
  severity: string;
  message: string;
  created_at: string;
}

export interface RunLite {
  id: string;
  workspace_id: string;
  batch_id: string;
  kind: string;
  engine: string;
  collection_method: string;
  vendor: string | null;
  status: string;
  scheduled_for: string;
  expected_count: number | null;
  delivered_count: number | null;
  ok_count: number | null;
  error_count: number | null;
  cost_usd: number | null;
  fallback_reason: string | null;
  error: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AdminOverview {
  campaign: CampaignState;
  since: string;
  brands: BrandOverview[];
  totalSpendUsd: number;
  totalHeldUsd: number;
  spendByEngine: Record<string, number>;
  recentRuns: RunLite[];
  fallbacks: { runs: number; costUsd: number };
  alerts: AlertLite[];
  notices: string[];
}

/** The scheduler plans at SCHEDULE_HOUR_UTC daily and skips a brand that already has today's batch. */
export function nextScanText(input: { paused: boolean; campaignPaused: boolean; v3Enabled: boolean; lastScheduledDay: string | null }, now = new Date()): string {
  if (!input.v3Enabled) return "not on v3";
  if (input.campaignPaused) return "campaign paused";
  if (input.paused) return "paused";
  const today = now.toISOString().slice(0, 10);
  const nextDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  if (input.lastScheduledDay === today) return `${nextDay.toISOString().slice(0, 10)} 06:00 UTC`;
  if (now.getUTCHours() < 6) return `${today} 06:00 UTC`;
  return "next tick (due today)";
}

const RUN_COLUMNS =
  "id, workspace_id, batch_id, kind, engine, collection_method, vendor, status, scheduled_for, expected_count, delivered_count, ok_count, error_count, cost_usd, fallback_reason, error, created_at, completed_at";
const OPEN_STATUSES = ["queued", "submitted", "running", "analysing"];

function missingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "42703" || error.code === "42883" || /does not exist/i.test(error.message ?? "");
}

export async function loadCampaign(supabase: SupabaseClient): Promise<CampaignState> {
  const { data, error } = await supabase.from("visibility_admin_settings").select("value").eq("key", CAMPAIGN_SETTING_KEY).maybeSingle();
  if (error) return { paused: missingRelation(error) ? false : true, startedAt: null, tableMissing: missingRelation(error) };
  const value = (data?.value ?? {}) as { paused?: unknown; startedAt?: unknown };
  return { paused: value.paused === true, startedAt: typeof value.startedAt === "string" ? value.startedAt : null, tableMissing: false };
}

/** Dry-run accounting starts when the campaign was first started; before that, the last 30 days. */
export function accountingSince(campaign: CampaignState, now = new Date()): string {
  if (campaign.startedAt) return campaign.startedAt;
  return new Date(now.getTime() - 30 * 86_400_000).toISOString();
}

export async function loadOverview(supabase: SupabaseClient, now = new Date()): Promise<AdminOverview> {
  const notices: string[] = [];
  const campaign = await loadCampaign(supabase);
  if (campaign.tableMissing) notices.push("Admin migration not applied: campaign and per-brand controls are read-only defaults until it is.");
  const since = accountingSince(campaign, now);

  const { data: workspaceRows, error: wsError } = await supabase
    .from("workspaces")
    .select("id, slug, name, brand_profiles(brand_name, market, visibility_paused, spend_cap_usd, spend_cap_since)")
    .order("created_at", { ascending: true })
    .limit(200);
  if (wsError) {
    // Pre-migration the control columns do not exist; retry without them.
    if (!missingRelation(wsError)) throw new Error(`workspaces: ${wsError.code}`);
  }
  let rows = (workspaceRows ?? []) as Array<Record<string, unknown>>;
  if (wsError) {
    const { data: fallback } = await supabase.from("workspaces").select("id, slug, name, brand_profiles(brand_name, market)").order("created_at", { ascending: true }).limit(200);
    rows = (fallback ?? []) as Array<Record<string, unknown>>;
  }

  const spendByWorkspace = new Map<string, Record<string, number>>();
  const spendByEngine: Record<string, number> = {};
  {
    const { data, error } = await supabase.rpc("visibility_admin_spend", { p_since: since });
    if (error) {
      if (missingRelation(error)) notices.push("Spend aggregate unavailable until the admin migration is applied.");
      else notices.push(`Spend read failed (${error.code ?? "unknown"}).`);
    }
    for (const r of (data ?? []) as Array<{ workspace_id: string; engine: string; total_usd: number | string }>) {
      const usd = Number(r.total_usd) || 0;
      const per = spendByWorkspace.get(r.workspace_id) ?? {};
      per[r.engine] = (per[r.engine] ?? 0) + usd;
      spendByWorkspace.set(r.workspace_id, per);
      spendByEngine[r.engine] = (spendByEngine[r.engine] ?? 0) + usd;
    }
  }

  const held = new Map<string, { usd: number; count: number }>();
  {
    const { data, error } = await supabase.from("visibility_paid_operations").select("workspace_id, cost_usd, ceiling_usd, state").neq("state", "published").limit(5000);
    if (error && !missingRelation(error)) notices.push(`Reservations read failed (${error.code ?? "unknown"}).`);
    for (const r of (data ?? []) as Array<{ workspace_id: string; cost_usd: number | null; ceiling_usd: number }>) {
      const usd = Number(r.cost_usd ?? r.ceiling_usd) || 0;
      const cur = held.get(r.workspace_id) ?? { usd: 0, count: 0 };
      held.set(r.workspace_id, { usd: cur.usd + usd, count: cur.count + 1 });
    }
  }

  const runStats = new Map<string, { total: number; open: number; lastAt: string | null; lastBatch: string | null; lastScheduledDay: string | null }>();
  const lastBatchCost = new Map<string, number>();
  let recentRuns: RunLite[] = [];
  const fallbacks = { runs: 0, costUsd: 0 };
  {
    const { data, error } = await supabase.from("visibility_runs").select(RUN_COLUMNS).gte("created_at", since).order("created_at", { ascending: false }).limit(2000);
    if (error && !missingRelation(error)) notices.push(`Runs read failed (${error.code ?? "unknown"}).`);
    const runs = (data ?? []) as RunLite[];
    recentRuns = runs.slice(0, 60);
    for (const run of runs) {
      const cur = runStats.get(run.workspace_id) ?? { total: 0, open: 0, lastAt: null, lastBatch: null, lastScheduledDay: null };
      cur.total += 1;
      if (OPEN_STATUSES.includes(run.status)) cur.open += 1;
      if (!cur.lastAt) { cur.lastAt = run.created_at; cur.lastBatch = run.batch_id; }
      if (run.kind === "scheduled" && (!cur.lastScheduledDay || run.scheduled_for > cur.lastScheduledDay)) cur.lastScheduledDay = run.scheduled_for;
      runStats.set(run.workspace_id, cur);
      if (run.collection_method === "api_fallback") { fallbacks.runs += 1; fallbacks.costUsd += Number(run.cost_usd ?? 0); }
    }
    for (const run of runs) {
      const stat = runStats.get(run.workspace_id);
      if (stat?.lastBatch === run.batch_id && run.cost_usd != null) {
        lastBatchCost.set(run.workspace_id, (lastBatchCost.get(run.workspace_id) ?? 0) + Number(run.cost_usd));
      }
    }
  }

  const brands: BrandOverview[] = rows.map((row) => {
    const id = String(row.id);
    const profileRaw = row.brand_profiles;
    const profile = (Array.isArray(profileRaw) ? profileRaw[0] : profileRaw) as Record<string, unknown> | null | undefined;
    const per = spendByWorkspace.get(id) ?? {};
    const h = held.get(id) ?? { usd: 0, count: 0 };
    const stat = runStats.get(id) ?? { total: 0, open: 0, lastAt: null, lastBatch: null, lastScheduledDay: null };
    const cap = profile?.spend_cap_usd == null ? null : Number(profile.spend_cap_usd);
    const paused = profile?.visibility_paused === true;
    const v3Enabled = isV3EnabledForWorkspace(id);
    return {
      workspaceId: id,
      slug: String(row.slug ?? ""),
      brandName: String(profile?.brand_name ?? row.name ?? "(no brand)"),
      market: String(profile?.market ?? "US"),
      v3Enabled,
      paused,
      capUsd: cap !== null && Number.isFinite(cap) && cap > 0 ? cap : null,
      capSince: profile?.spend_cap_since ? String(profile.spend_cap_since) : null,
      spendUsd: Object.values(per).reduce((a, b) => a + b, 0),
      spendByEngine: per,
      heldUsd: h.usd,
      openReservations: h.count,
      runsTotal: stat.total,
      runsOpen: stat.open,
      lastRunAt: stat.lastAt,
      lastScanCostUsd: lastBatchCost.has(id) ? lastBatchCost.get(id)! : null,
      lastScheduledDay: stat.lastScheduledDay,
      nextScan: nextScanText({ paused, campaignPaused: campaign.paused, v3Enabled, lastScheduledDay: stat.lastScheduledDay }, now),
    };
  });

  let alerts: AlertLite[] = [];
  {
    const { data, error } = await supabase.from("visibility_alerts").select("id, workspace_id, kind, severity, message, created_at").is("acknowledged_at", null).order("created_at", { ascending: false }).limit(50);
    if (error && !missingRelation(error)) notices.push(`Alerts read failed (${error.code ?? "unknown"}).`);
    alerts = (data ?? []) as AlertLite[];
  }
  // Brands with activity first, then the rest alphabetically.
  brands.sort((a, b) => Number(b.v3Enabled) - Number(a.v3Enabled) || b.spendUsd - a.spendUsd || a.brandName.localeCompare(b.brandName));

  return {
    campaign,
    since,
    brands,
    totalSpendUsd: brands.reduce((a, b) => a + b.spendUsd, 0),
    totalHeldUsd: brands.reduce((a, b) => a + b.heldUsd, 0),
    spendByEngine,
    recentRuns,
    fallbacks,
    alerts,
    notices,
  };
}

export async function loadBrandRuns(supabase: SupabaseClient, workspaceId: string, limit = 120): Promise<RunLite[]> {
  const { data, error } = await supabase.from("visibility_runs").select(RUN_COLUMNS).eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(limit);
  if (error) return [];
  return (data ?? []) as RunLite[];
}

/** Measured per-answer rates from the 2026-09-09 dry run (docs/brain/01-product/Cost Economics.md). ChatGPT goes through the Oxylabs collector for every kind of run (founder call 2026-09-12). */
export const REPLACEMENT_RATE_USD: Record<string, number> = {
  chatgpt: 0.0015,
  gemini: 0.0225,
  perplexity: 0.0053,
  claude: 0.052,
};
export const ANALYSIS_RATE_USD = 0.002;

export interface ReplacementEstimate {
  batchId: string | null;
  scheduledFor: string | null;
  perEngine: Array<{ engine: EngineId; label: string; missing: number; estimateUsd: number }>;
  totalMissing: number;
  totalUsd: number;
  /** Runs in that batch still open; their prompts are never counted as missing. */
  inFlight: number;
}

/** Missing answers in the brand's latest scheduled batch: expected minus ok, per CLOSED engine run. */
export async function estimateReplacements(supabase: SupabaseClient, workspaceId: string): Promise<ReplacementEstimate> {
  const runs = await loadBrandRuns(supabase, workspaceId, 200);
  const latest = runs.find((r) => r.kind === "scheduled" && !OPEN_STATUSES.includes(r.status));
  if (!latest) return { batchId: null, scheduledFor: null, perEngine: [], totalMissing: 0, totalUsd: 0, inFlight: 0 };
  const inFlight = runs.filter((r) => r.batch_id === latest.batch_id && OPEN_STATUSES.includes(r.status)).length;
  // A sibling run still collecting has no ok rows yet; counting it would buy its prompts twice.
  const batch = runs.filter((r) => r.batch_id === latest.batch_id && !OPEN_STATUSES.includes(r.status));
  const perEngine = batch
    .map((r) => {
      const missing = Math.max(0, (r.expected_count ?? 0) - (r.ok_count ?? 0));
      const rate = REPLACEMENT_RATE_USD[r.engine] ?? REPLACEMENT_RATE_USD.claude;
      return { engine: r.engine as EngineId, label: ENGINE_LABELS[r.engine as EngineId] ?? r.engine, missing, estimateUsd: missing * (rate + ANALYSIS_RATE_USD) };
    })
    .filter((e) => e.missing > 0);
  return {
    batchId: latest.batch_id,
    scheduledFor: latest.scheduled_for,
    perEngine,
    totalMissing: perEngine.reduce((a, b) => a + b.missing, 0),
    totalUsd: perEngine.reduce((a, b) => a + b.estimateUsd, 0),
    inFlight,
  };
}

export const OPEN_RUN_STATUSES_ADMIN = OPEN_STATUSES;

export async function loadRecentActions(supabase: SupabaseClient, limit = 30): Promise<Array<{ id: string; action: string; workspace_id: string | null; payload: Record<string, unknown>; created_at: string }>> {
  const { data, error } = await supabase.from("visibility_admin_actions").select("id, action, workspace_id, payload, created_at").order("created_at", { ascending: false }).limit(limit);
  if (error) return [];
  return (data ?? []) as Array<{ id: string; action: string; workspace_id: string | null; payload: Record<string, unknown>; created_at: string }>;
}

export function usd(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  return `$${n.toFixed(digits)}`;
}
