// Live-preview read for /api/scans/progress: which previewed raw answers have a USABLE analysis at
// the current version. Anything else is null (not yet analysed, older version, parse error,
// indeterminate): null never becomes "no brand hit" (R2-U1).
import type { SupabaseClient } from "@supabase/supabase-js";
import { ANALYSIS_VERSION } from "./constants";

export const PREVIEW_ANALYSIS_COLUMNS = "raw_answer_id, brand_mentioned, status, indeterminate, analysis_version";

interface PreviewAnalysisRow {
  raw_answer_id: string;
  brand_mentioned: boolean | null;
  status: string | null;
  indeterminate: boolean | null;
  analysis_version: string | null;
}

/** A row's preview value: a boolean only when the analysis ran clean at this version; otherwise null. */
export function previewMention(row: Pick<PreviewAnalysisRow, "brand_mentioned" | "status" | "indeterminate" | "analysis_version">): boolean | null {
  if (row.analysis_version !== ANALYSIS_VERSION) return null;
  if (row.status !== "ok" || row.indeterminate) return null;
  return Boolean(row.brand_mentioned);
}

/** Map raw_answer_id -> brand mentioned (true / false) or null when nothing usable exists. Only ids with a usable analysis are present. */
export async function loadPreviewMentions(supabase: SupabaseClient, rawAnswerIds: string[]): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>();
  if (rawAnswerIds.length === 0) return out;
  const { data } = await supabase
    .from("visibility_analyses")
    .select(PREVIEW_ANALYSIS_COLUMNS)
    .in("raw_answer_id", rawAnswerIds)
    .eq("analysis_version", ANALYSIS_VERSION);
  for (const row of (data ?? []) as PreviewAnalysisRow[]) {
    const value = previewMention(row);
    if (value !== null) out.set(String(row.raw_answer_id), value);
  }
  return out;
}
