// Two-page brand report for outreach. Every number comes from stored v3 rows; nothing is
// modelled. Missing data renders as "n/a", never as zero.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE_LABELS, type EngineId } from "@/lib/visibility/v3/constants";
import { loadHeadlineSeries } from "@/lib/visibility/v3/headline-store";
import { loadV3Samples, type V3ReadRow } from "@/lib/visibility/v3/read-model";
import { meanOf, rateOf, weightedByClass } from "@/lib/visibility/prompt-class";
import { promptClassFromFlag } from "@/lib/visibility/v3/prompt-classifier";

export interface ReportRate { label: string; mentioned: number; analysed: number; rate: number | null }
export interface BrandReport {
  workspaceId: string;
  brandName: string;
  websiteUrl: string | null;
  market: string;
  windowDays: number;
  generatedAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  overall: ReportRate;
  prominence: number | null;
  byEngine: ReportRate[];
  trend: Array<{ periodEnd: string; visibility: number }>;
  competitors: Array<{ name: string; answers: number; share: number }>;
  sources: Array<{ domain: string; citations: number }>;
  bestPrompts: Array<{ prompt: string; rate: number; answers: number }>;
  worstPrompts: Array<{ prompt: string; rate: number; answers: number }>;
  runsCounted: number;
}

function rate(mentioned: number, analysed: number): number | null {
  return analysed > 0 ? Math.round((mentioned / analysed) * 10000) / 100 : null;
}

const classOfRow = (row: V3ReadRow) => promptClassFromFlag(row.raw.is_branded, row.raw.prompt_text);

/** Market Visibility over these rows: each prompt class's mention rate, blended 80 / 10 / 10. */
function marketRate(rows: V3ReadRow[]): number | null {
  const value = weightedByClass(rows, classOfRow, (group) => rateOf(group, (r) => Boolean(r.analysis?.brand_mentioned))).value;
  return value === null ? null : Math.round(value * 100) / 100;
}

function isCounted(row: V3ReadRow): boolean {
  return row.raw.status === "ok" && row.analysis?.status === "ok" && !row.analysis.indeterminate;
}

export async function buildBrandReport(supabase: SupabaseClient, workspaceId: string, windowDays = 28, now = new Date()): Promise<BrandReport | null> {
  const { data: profile } = await supabase.from("brand_profiles").select("brand_name, website_url, market").eq("workspace_id", workspaceId).maybeSingle();
  if (!profile) return null;

  const set = await loadV3Samples(workspaceId, windowDays, { supabase, now: () => now });
  const rows = set.rows.filter(isCounted);

  const overallMentioned = rows.filter((r) => r.analysis?.brand_mentioned).length;
  // Prominence here is the average position among mentioned answers with a position, blended
  // 80 / 10 / 10 by prompt class; the published index is smoothed and lives in the headline series below.
  const avgPosition = weightedByClass(rows, classOfRow, (group) =>
    meanOf(group.map((r) => (r.analysis?.brand_mentioned ? r.analysis.brand_position : null)))
  ).value;

  const byEngineMap = new Map<string, { m: number; a: number; rows: V3ReadRow[] }>();
  const byPrompt = new Map<string, { m: number; a: number }>();
  const competitorCounts = new Map<string, number>();
  const domainCounts = new Map<string, number>();
  for (const row of rows) {
    const e = byEngineMap.get(row.raw.engine) ?? { m: 0, a: 0, rows: [] };
    e.a += 1; if (row.analysis?.brand_mentioned) e.m += 1;
    e.rows.push(row);
    byEngineMap.set(row.raw.engine, e);
    const p = byPrompt.get(row.raw.prompt_text) ?? { m: 0, a: 0 };
    p.a += 1; if (row.analysis?.brand_mentioned) p.m += 1;
    byPrompt.set(row.raw.prompt_text, p);
    for (const name of row.analysis?.competitor_names ?? []) competitorCounts.set(name, (competitorCounts.get(name) ?? 0) + 1);
    for (const c of row.raw.citations ?? []) if (c.domain) domainCounts.set(c.domain, (domainCounts.get(c.domain) ?? 0) + 1);
  }

  const byEngine: ReportRate[] = [...byEngineMap.entries()]
    .map(([engine, v]) => ({ label: ENGINE_LABELS[engine as EngineId] ?? engine, mentioned: v.m, analysed: v.a, rate: marketRate(v.rows) }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  const prompts = [...byPrompt.entries()].filter(([, v]) => v.a >= 2).map(([prompt, v]) => ({ prompt, rate: rate(v.m, v.a) ?? 0, answers: v.a }));
  const bestPrompts = [...prompts].sort((a, b) => b.rate - a.rate || b.answers - a.answers).slice(0, 5);
  const worstPrompts = [...prompts].sort((a, b) => a.rate - b.rate || b.answers - a.answers).slice(0, 5);

  let trend: Array<{ periodEnd: string; visibility: number }> = [];
  try {
    const series = await loadHeadlineSeries(workspaceId, 12, { supabase });
    trend = series.map((h) => ({ periodEnd: h.periodEnd, visibility: h.visibility }));
  } catch { trend = []; }

  const dates = rows.map((r) => r.raw.generated_at ?? r.raw.created_at).filter(Boolean).sort();
  return {
    workspaceId,
    brandName: String(profile.brand_name ?? ""),
    websiteUrl: profile.website_url ? String(profile.website_url) : null,
    market: String(profile.market ?? "US"),
    windowDays,
    generatedAt: now.toISOString(),
    periodStart: dates[0] ?? null,
    periodEnd: dates[dates.length - 1] ?? null,
    overall: { label: "All engines", mentioned: overallMentioned, analysed: rows.length, rate: marketRate(rows) },
    prominence: avgPosition === null ? null : Math.round(avgPosition * 10) / 10,
    byEngine,
    trend,
    competitors: [...competitorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, answers]) => ({ name, answers, share: rows.length ? Math.round((answers / rows.length) * 1000) / 10 : 0 })),
    sources: [...domainCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([domain, citations]) => ({ domain, citations })),
    bestPrompts,
    worstPrompts,
    runsCounted: new Set(rows.map((r) => r.run.id)).size,
  };
}
