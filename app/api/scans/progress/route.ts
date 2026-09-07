import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { COLLECTION_METHOD_LABELS, ENGINE_LABELS, type CollectionMethod, type EngineId } from "@/lib/visibility/v3/constants";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { loadPreviewMentions } from "@/lib/visibility/v3/progress-preview";
import { listBatchRuns } from "@/lib/visibility/v3/runs-store";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREVIEW_LIMIT = 5;
const PREVIEW_CHARS = 400;

/** Partial-progress view of one Run Now / onboarding batch, for the dashboard's live preview. */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const batchId = new URL(request.url).searchParams.get("batchId")?.trim() ?? "";
  if (!UUID_RE.test(batchId)) return NextResponse.json({ error: "batchId is required" }, { status: 400 });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });

  const runs = await listBatchRuns(batchId, defaultDeps({ supabase }));
  if (runs.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Membership is checked against the batch's own workspace, never a client-supplied one.
  const workspaceId = runs[0].workspace_id;
  const { data: member } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const runIds = runs.map((r) => r.id);
  const { data: rawRows } = await supabase
    .from("visibility_raw_answers")
    .select("id, engine, collection_method, prompt_text, answer_text, citations, status, created_at")
    .in("run_id", runIds)
    .in("status", ["ok", "no_surface"])
    .order("created_at", { ascending: false })
    .limit(PREVIEW_LIMIT);
  const raw = (rawRows ?? []) as Array<{
    id: string;
    engine: EngineId;
    collection_method: string;
    prompt_text: string;
    answer_text: string | null;
    citations: unknown[] | null;
    status: string;
    created_at: string;
  }>;

  // Only a clean analysis at the current version yields true / false; anything else stays null (R2-U1).
  const mentions = await loadPreviewMentions(supabase, raw.map((r) => r.id));

  const openStatuses = new Set(["queued", "submitted", "running", "analysing"]);
  const done = runs.every((r) => !openStatuses.has(r.status));
  const anyOk = runs.some((r) => r.status === "completed" || r.status === "partial");

  return NextResponse.json({
    ok: true,
    batchId,
    kind: runs[0].kind,
    done,
    status: done ? (anyOk ? "completed" : "failed") : "running",
    runs: runs.map((r) => ({
      id: r.id,
      engine: r.engine,
      engineLabel: ENGINE_LABELS[r.engine] ?? r.engine,
      method: r.collection_method,
      methodLabel: COLLECTION_METHOD_LABELS[r.collection_method as CollectionMethod] ?? r.collection_method,
      status: r.status,
      expected: r.expected_count,
      delivered: r.delivered_count,
      ok: r.ok_count,
      noSurface: r.no_surface_count,
      errors: r.error_count,
      fallbackOf: r.fallback_of,
      deadlineAt: r.deadline_at,
    })),
    preview: raw.map((r) => ({
      id: r.id,
      engine: r.engine,
      engineLabel: ENGINE_LABELS[r.engine] ?? r.engine,
      method: r.collection_method,
      methodLabel: COLLECTION_METHOD_LABELS[r.collection_method as CollectionMethod] ?? r.collection_method,
      promptText: r.prompt_text,
      answerText: (r.answer_text ?? "").slice(0, PREVIEW_CHARS),
      citations: Array.isArray(r.citations) ? r.citations.length : 0,
      status: r.status,
      brandMentioned: mentions.get(r.id) ?? null,
      createdAt: r.created_at,
    })),
  });
}
