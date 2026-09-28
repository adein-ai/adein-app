import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isV3EnabledForWorkspace } from "@/lib/visibility/v3/config";
import { ANALYSIS_VERSION } from "@/lib/visibility/v3/constants";
import { fetchAllByIdKeyset } from "@/lib/visibility/v3/runs-store";

/* Prompt Portfolio, grades every tracked prompt against the last 3 completed
   scans and pairs dead-weight prompts with the strongest Discover candidate.
   Grade rules (each shown verbatim in the UI tooltip, reason-everything):
     A  mentioned on every scanned engine, avg rank ≤ 3
     B  mentioned on most engines, or mentioned with avg rank ≤ 5
     C  mentioned somewhere but weak, or absent this scan (not yet dead)
     D  zero mentions in each of the last 3 scans (needs ≥3 scans of history) */

export const PORTFOLIO_SCAN_WINDOW = 3;

export type PortfolioGrade = "A" | "B" | "C" | "D";

export interface PortfolioEngineCell {
  platform: string;
  mentioned: boolean;
  position: number | null;
}

export interface PortfolioPromptRow {
  id: string;
  promptText: string;
  createdAt: string;
  /** null until the prompt has appeared in at least one completed scan */
  grade: PortfolioGrade | null;
  gradeReason: string;
  subLine: string;
  engines: PortfolioEngineCell[];
  avgRank: number | null;
  /** avg prompt score per scan, oldest→latest; null = prompt not in that scan */
  spark: (number | null)[];
  scansSeen: number;
}

export interface PortfolioSwapSuggestion {
  retirePromptId: string;
  retirePromptText: string;
  retireEvidence: string;
  candidateId: string;
  candidateText: string;
  candidateEvidence: string;
}

export interface PromptPortfolio {
  scansCount: number;
  scanWindow: number;
  coldStart: boolean;
  earning: number;
  weak: number;
  dead: number;
  unscanned: number;
  rows: PortfolioPromptRow[];
  swap: PortfolioSwapSuggestion | null;
}

interface ScanResultRow {
  scanId: string;
  prompt: string;
  platform: string;
  mentioned: boolean;
  position: number | null;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Display order, A earns most; unscanned rows (no grade) rank 0. */
const GRADE_RANK: Record<PortfolioGrade, number> = { A: 4, B: 3, C: 2, D: 1 };

/** Same shape as the B2 per-prompt score: base 45 + 35/position + flat pos bonus. */
function promptScore(mentioned: boolean, position: number | null): number {
  if (!mentioned) return 0;
  const posPart = position && position > 0 ? 35 / position : 10;
  return Math.min(100, Math.round(45 + posPart + 10));
}


type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

async function loadLegacyScanResults(supabase: Db, workspaceId: string): Promise<{ scanIds: string[]; results: ScanResultRow[] }> {
  const { data: scans } = await supabase
    .from("scans")
    .select("id, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(PORTFOLIO_SCAN_WINDOW);
  const scanIds = (scans ?? []).map((s) => String(s.id));
  if (scanIds.length === 0) return { scanIds, results: [] };
  const { data: rows } = await supabase
    .from("scan_prompt_results")
    .select("scan_id, prompt, platform, mentioned, position")
    .in("scan_id", scanIds);
  const results = (rows ?? []).map((r) => ({
    scanId: String(r.scan_id),
    prompt: String(r.prompt),
    platform: String(r.platform ?? "chatgpt"),
    mentioned: Boolean(r.mentioned),
    position:
      r.position === null || r.position === undefined || Number(r.position) <= 0 ? null : Number(r.position),
  }));
  return { scanIds, results };
}

/**
 * v3: a "scan" is a batch (one Run Now, onboarding or scheduled day). The latest
 * PORTFOLIO_SCAN_WINDOW batches with at least one finished run, newest first; one result per
 * (batch, prompt, engine) from the CURRENT analysis version. Indeterminate answers are left out,
 * as everywhere else. Reads are chunked at 100 ids and keyset-paged (review 2026-09-29: an
 * unchunked .in() over hundreds of ids and the 1,000-row cap had silently dropped results), and
 * a failed read throws rather than showing every prompt as unscanned.
 */
async function loadV3ScanResults(supabase: Db, workspaceId: string): Promise<{ scanIds: string[]; results: ScanResultRow[] }> {
  const { data: runs, error: runsError } = await supabase
    .from("visibility_runs")
    .select("id, batch_id, created_at")
    .eq("workspace_id", workspaceId)
    .in("kind", ["scheduled", "on_demand", "onboarding"])
    .in("status", ["completed", "partial"])
    .order("created_at", { ascending: false })
    .limit(200);
  if (runsError) throw new Error(`visibility_runs unreadable: ${runsError.code ?? "unknown"}`);
  const batchIds: string[] = [];
  for (const r of (runs ?? []) as Array<{ batch_id: string }>) {
    if (!batchIds.includes(String(r.batch_id))) batchIds.push(String(r.batch_id));
    if (batchIds.length === PORTFOLIO_SCAN_WINDOW) break;
  }
  const runBatch = new Map<string, string>();
  for (const r of (runs ?? []) as Array<{ id: string; batch_id: string }>) {
    if (batchIds.includes(String(r.batch_id))) runBatch.set(String(r.id), String(r.batch_id));
  }
  if (runBatch.size === 0) return { scanIds: [], results: [] };

  const runIds = [...runBatch.keys()];
  const answerRows: Array<{ id: string; run_id: string; prompt_text: string; engine: string }> = [];
  for (let i = 0; i < runIds.length; i += 100) {
    answerRows.push(
      ...(await fetchAllByIdKeyset<{ id: string; run_id: string; prompt_text: string; engine: string }>(() =>
        supabase.from("visibility_raw_answers").select("id, run_id, prompt_text, engine").in("run_id", runIds.slice(i, i + 100))
      ))
    );
  }
  if (answerRows.length === 0) return { scanIds: batchIds, results: [] };

  type AnalysisLite = { id: string; raw_answer_id: string; brand_mentioned: boolean; brand_position: number | null; indeterminate: boolean };
  const analysisByAnswer = new Map<string, AnalysisLite>();
  for (let i = 0; i < answerRows.length; i += 100) {
    const rows = await fetchAllByIdKeyset<AnalysisLite>(() =>
      supabase
        .from("visibility_analyses")
        .select("id, raw_answer_id, brand_mentioned, brand_position, indeterminate")
        .eq("analysis_version", ANALYSIS_VERSION)
        .in("raw_answer_id", answerRows.slice(i, i + 100).map((a) => a.id))
    );
    for (const a of rows) analysisByAnswer.set(String(a.raw_answer_id), a);
  }

  const results: ScanResultRow[] = [];
  const seen = new Set<string>();
  for (const answer of answerRows) {
    const analysis = analysisByAnswer.get(String(answer.id));
    if (!analysis || analysis.indeterminate) continue;
    const scanId = runBatch.get(String(answer.run_id)) as string;
    // A collector run and its API fallback in one batch must not give an engine two cells.
    const key = `${scanId}|${answer.prompt_text.trim().toLowerCase()}|${answer.engine}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({
      scanId,
      prompt: String(answer.prompt_text),
      platform: String(answer.engine),
      mentioned: Boolean(analysis.brand_mentioned),
      position: analysis.brand_mentioned && analysis.brand_position && analysis.brand_position > 0 ? analysis.brand_position : null,
    });
  }
  return { scanIds: batchIds, results };
}

export async function buildPromptPortfolio(
  workspaceId: string
): Promise<PromptPortfolio | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: prompts } = await supabase
    .from("kb_prompts")
    .select("id, prompt_text, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  // v3 workspaces store scans as run batches, not in the legacy `scans` table (Day 0 finding
  // 2026-09-29: the page said "No completed scan yet" for every v3 brand).
  const { scanIds, results } = isV3EnabledForWorkspace(workspaceId)
    ? await loadV3ScanResults(supabase, workspaceId)
    : await loadLegacyScanResults(supabase, workspaceId);
  const scansCount = scanIds.length;

  // scanIds[0] is the latest; spark wants oldest→latest.
  const orderedScanIds = [...scanIds].reverse();
  const byPrompt = new Map<string, ScanResultRow[]>();
  for (const r of results) {
    const key = norm(r.prompt);
    const list = byPrompt.get(key) ?? [];
    list.push(r);
    byPrompt.set(key, list);
  }

  const latestScanId = scanIds[0] ?? null;
  const coldStart = scansCount < PORTFOLIO_SCAN_WINDOW;

  const rows: PortfolioPromptRow[] = (prompts ?? []).map((p) => {
    const text = String(p.prompt_text);
    const mine = byPrompt.get(norm(text)) ?? [];
    const scanIdsSeen = new Set(mine.map((r) => r.scanId));
    const scansSeen = scanIdsSeen.size;

    const latest = latestScanId
      ? mine.filter((r) => r.scanId === latestScanId)
      : [];
    const engines: PortfolioEngineCell[] = latest
      .map((r) => ({ platform: r.platform, mentioned: r.mentioned, position: r.position }))
      .sort((a, b) => a.platform.localeCompare(b.platform));

    // Null keeps unscanned windows visible as gaps, never fake a trend.
    const spark = orderedScanIds.map((id) => {
      if (!scanIdsSeen.has(id)) return null;
      const inScan = mine.filter((r) => r.scanId === id);
      return Math.round(
        inScan.reduce((s, r) => s + promptScore(r.mentioned, r.position), 0) /
          inScan.length
      );
    });

    const mentionedLatest = latest.filter((r) => r.mentioned);
    const ranks = mentionedLatest
      .map((r) => r.position)
      .filter((v): v is number => v !== null);
    const avgRank =
      ranks.length > 0
        ? Math.round((ranks.reduce((s, v) => s + v, 0) / ranks.length) * 10) / 10
        : null;

    // Dead = zero mentions in every scan of the full window (needs full history).
    const windowScansSeen = scanIds.filter((id) => scanIdsSeen.has(id));
    const deadAcrossWindow =
      !coldStart &&
      windowScansSeen.length >= PORTFOLIO_SCAN_WINDOW &&
      mine.every((r) => !r.mentioned);

    let grade: PortfolioGrade | null = null;
    let gradeReason = "";
    let subLine = "";

    if (scansSeen === 0) {
      gradeReason = "Not scanned yet, appears after your next Run now.";
      subLine = "Added, waiting for the next scan";
    } else if (deadAcrossWindow) {
      grade = "D";
      gradeReason = `D, zero mentions across your last ${PORTFOLIO_SCAN_WINDOW} scans on every engine.`;
      subLine = `Dead weight, 0 mentions across ${PORTFOLIO_SCAN_WINDOW} scans`;
    } else if (
      engines.length > 0 &&
      mentionedLatest.length === engines.length &&
      avgRank !== null &&
      avgRank <= 3
    ) {
      grade = "A";
      gradeReason = "A, mentioned on every scanned engine with avg rank ≤ 3.";
      subLine = `Mentioned on every engine · avg rank #${avgRank}`;
    } else if (
      mentionedLatest.length > 0 &&
      (mentionedLatest.length > engines.length / 2 ||
        (avgRank !== null && avgRank <= 5))
    ) {
      grade = "B";
      gradeReason =
        "B, mentioned on most engines, or mentioned with avg rank ≤ 5.";
      subLine = `Mentioned on ${mentionedLatest.length} of ${engines.length} engines${
        avgRank !== null ? ` · avg rank #${avgRank}` : ""
      }`;
    } else if (mentionedLatest.length > 0) {
      grade = "C";
      gradeReason = "C, mentioned somewhere, but on a minority of engines.";
      subLine = `Weak, mentioned on ${mentionedLatest.length} of ${engines.length} engines`;
    } else {
      grade = "C";
      gradeReason = coldStart
        ? `C, absent this scan; dead weight needs ${PORTFOLIO_SCAN_WINDOW} scans of evidence (${scansCount}/${PORTFOLIO_SCAN_WINDOW} so far).`
        : "C, absent in the latest scan, but has appeared before.";
      subLine = "Absent in the latest scan";
    }

    return {
      id: String(p.id),
      promptText: text,
      createdAt: String(p.created_at),
      grade,
      gradeReason,
      subLine,
      engines,
      avgRank,
      spark,
      scansSeen,
    };
  });

  // Best-earning prompts first, dead weight last, never-scanned rows after
  // that (no grade is not a bad grade). Ties keep the query's oldest-first
  // order, which is what the Swap Advisor below retires.
  rows.sort((a, b) => {
    const byGrade =
      (b.grade ? GRADE_RANK[b.grade] : 0) - (a.grade ? GRADE_RANK[a.grade] : 0);
    if (byGrade !== 0) return byGrade;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const earning = rows.filter((r) => r.grade === "A" || r.grade === "B").length;
  const weak = rows.filter((r) => r.grade === "C").length;
  const dead = rows.filter((r) => r.grade === "D").length;
  const unscanned = rows.filter((r) => r.grade === null).length;

  // Swap advisor: oldest dead prompt (all dead rows are tied at 0 mentions)
  // × strongest pending Discover candidate not already tracked.
  let swap: PortfolioSwapSuggestion | null = null;
  const deadRows = rows.filter((r) => r.grade === "D");
  if (deadRows.length > 0) {
    const tracked = new Set(rows.map((r) => norm(r.promptText)));
    const { data: candidates } = await supabase
      .from("prompt_candidates")
      .select("id, prompt_text, discovery_signal_score, tracking_priority")
      .eq("workspace_id", workspaceId)
      .eq("status", "pending")
      .order("tracking_priority", { ascending: false })
      .limit(10);
    const best = (candidates ?? []).find(
      (c) => !tracked.has(norm(String(c.prompt_text)))
    );
    if (best) {
      const signal =
        best.discovery_signal_score === null
          ? null
          : Math.round(Number(best.discovery_signal_score));
      const retire = deadRows[0];
      swap = {
        retirePromptId: retire.id,
        retirePromptText: retire.promptText,
        retireEvidence: `0 mentions · ${PORTFOLIO_SCAN_WINDOW} scans · no engine has answered with you`,
        candidateId: String(best.id),
        candidateText: String(best.prompt_text),
        candidateEvidence:
          signal !== null
            ? `discovery signal ${signal}/100 · top of your Discover queue`
            : "top of your Discover queue",
      };
    }
  }

  return {
    scansCount,
    scanWindow: PORTFOLIO_SCAN_WINDOW,
    coldStart,
    earning,
    weak,
    dead,
    unscanned,
    rows,
    swap,
  };
}
