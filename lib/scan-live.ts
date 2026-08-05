import { getSupabaseAdmin } from "@/lib/supabase/server";

/* Transient per-answer events emitted while a scan runs, feeding the live
   first-scan stream. Best-effort by design: a failed event insert must never
   fail (or slow) the scan itself, so every write is fire-and-forget. */

export interface ScanLiveEvent {
  platform: string;
  prompt: string;
  mentioned: boolean;
  position: number | null;
  summary: string;
}

export function emitScanLiveEvent(workspaceId: string, event: ScanLiveEvent): void {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  void supabase
    .from("scan_live_events")
    .insert({
      workspace_id: workspaceId,
      platform: event.platform,
      prompt: event.prompt,
      mentioned: event.mentioned,
      position: event.position,
      summary: event.summary.slice(0, 400),
    })
    .then(({ error }) => {
      if (error) console.error("scan_live_events insert failed", error.message);
    });
}

export async function clearScanLiveEvents(workspaceId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    await supabase.from("scan_live_events").delete().eq("workspace_id", workspaceId);
  } catch {
    // transient rows — the next scan's clear will catch them
  }
}

export async function listScanLiveEvents(workspaceId: string): Promise<
  Array<ScanLiveEvent & { id: string; createdAt: string }>
> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("scan_live_events")
    .select("id, platform, prompt, mentioned, position, summary, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true })
    .limit(80);
  if (error || !data) return [];
  return data.map((row) => ({
    id: String(row.id),
    platform: String(row.platform),
    prompt: String(row.prompt),
    mentioned: Boolean(row.mentioned),
    position: row.position === null ? null : Number(row.position),
    summary: String(row.summary ?? ""),
    createdAt: String(row.created_at),
  }));
}
