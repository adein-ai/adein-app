// Supabase-backed store for the Bright Data webhook. Kept apart from the handler so tests inject a fake
// or, for the end-to-end webhook test, this real store over the in-memory client.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { OxylabsWebhookStore } from "./oxylabs-callback";
import type { WebhookStore } from "./webhook-handler";

export function createSupabaseWebhookStore(supabaseClient: SupabaseClient | null = null): WebhookStore {
  const client = () => {
    const supabase = supabaseClient ?? getSupabaseAdmin();
    if (!supabase) throw new Error("Supabase admin client unavailable");
    return supabase;
  };
  return {
    async insertEvent({ vendor, eventKey, payloadBytes }) {
      const { data, error } = await client()
        .from("visibility_webhook_events")
        .insert({ vendor, event_key: eventKey, payload_bytes: payloadBytes, status: "received" })
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505" || (error.message ?? "").includes("duplicate")) return { eventId: null, duplicate: true };
        throw new Error(`webhook event insert failed: ${error.code ?? "unknown"}`);
      }
      return { eventId: String(data.id), duplicate: false };
    },
    async findRunByVendorJob(vendor, vendorJobId) {
      const { data, error } = await client()
        .from("visibility_runs")
        .select("id, status")
        .eq("vendor", vendor)
        .eq("vendor_job_id", vendorJobId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error || !data) return null;
      return { id: String(data.id), status: String(data.status) };
    },
    async markEvent(eventId, patch) {
      await client()
        .from("visibility_webhook_events")
        .update({
          status: patch.status,
          run_id: patch.runId ?? null,
          error: patch.error ?? null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", eventId);
    },
  };
}

/** The Bright Data store plus a run lookup by id: Oxylabs callbacks name their run in the URL. */
export function createSupabaseOxylabsWebhookStore(supabaseClient: SupabaseClient | null = null): OxylabsWebhookStore {
  const base = createSupabaseWebhookStore(supabaseClient);
  return {
    ...base,
    async getRun(runId) {
      const supabase = supabaseClient ?? getSupabaseAdmin();
      if (!supabase) throw new Error("Supabase admin client unavailable");
      const { data, error } = await supabase
        .from("visibility_runs")
        .select("id, status, vendor, vendor_job_ids")
        .eq("id", runId)
        .maybeSingle();
      if (error || !data) return null;
      return {
        id: String(data.id),
        status: String(data.status),
        vendor: data.vendor ? String(data.vendor) : null,
        vendor_job_ids: Array.isArray(data.vendor_job_ids) ? data.vendor_job_ids.map(String) : [],
      };
    },
  };
}
