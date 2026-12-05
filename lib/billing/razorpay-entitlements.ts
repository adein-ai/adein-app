// Razorpay → entitlements, the same rules as the Stripe path (entitlements.ts):
//  - only a verified webhook or a direct re-fetch from Razorpay writes access;
//  - every event re-fetches the subscription, so the payload is a sync signal, never the truth;
//  - idempotent per event id (billing_webhook_events), retried when an earlier attempt errored;
//  - an event older than the last applied one reconciles from Razorpay instead of applying.
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isForeignActiveSubscription, writeEntitlement } from "./entitlements";
import { razorpayPayment, recordPayment } from "./payments";
import {
  mapRazorpayStatus,
  planForRazorpayPlanId,
  retrieveRazorpaySubscription,
  type RazorpayEvent,
  type RazorpaySubscription,
} from "./razorpay";

function isoFromUnix(value: number | null | undefined): string | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? new Date(value * 1000).toISOString() : null;
}

function notesWorkspaceId(notes: RazorpaySubscription["notes"]): string | null {
  if (!notes || Array.isArray(notes)) return null;
  const id = (notes as Record<string, unknown>).workspace_id;
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/**
 * Razorpay keeps a cancel-at-cycle-end subscription "active" until the cycle ends and exposes no
 * stable flag for it, so the scheduled cancel is ours: set when Razorpay confirmed our cancel call,
 * carried forward while the same subscription stays active.
 */
export function cancelScheduledFor(existing: Record<string, unknown> | null | undefined, sub: RazorpaySubscription): boolean {
  return (
    sub.status === "active" &&
    Boolean(existing?.cancel_at_period_end) &&
    String(existing?.razorpay_subscription_id ?? "") === sub.id
  );
}

export function razorpaySubscriptionToRow(
  sub: RazorpaySubscription,
  options: { cancelScheduled?: boolean } = {}
): Record<string, unknown> {
  const mapped = mapRazorpayStatus(sub.status);
  const periodEnd = isoFromUnix(sub.current_end) ?? isoFromUnix(sub.ended_at);
  return {
    plan: planForRazorpayPlanId(sub.plan_id) ?? "standard",
    source: "razorpay",
    stripe_status: mapped,
    razorpay_status: sub.status,
    razorpay_subscription_id: sub.id,
    razorpay_customer_id: sub.customer_id ?? null,
    razorpay_plan_id: sub.plan_id ?? null,
    billing_interval: "month",
    // "cancelled" ends access at the period end; an active subscription with a confirmed
    // cycle-end cancel shows as cancelling (see cancelScheduledFor).
    cancel_at_period_end: sub.status === "cancelled" || Boolean(options.cancelScheduled),
    canceled_at: sub.status === "cancelled" || sub.status === "completed" ? isoFromUnix(sub.ended_at) : null,
    current_period_start: isoFromUnix(sub.current_start),
    current_period_end: periodEnd,
    access_ends_at: periodEnd,
    subscription_started_at: isoFromUnix(sub.start_at),
    last_synced_at: new Date().toISOString(),
  };
}

async function workspaceIdForSubscription(sub: RazorpaySubscription): Promise<string | null> {
  const fromNotes = notesWorkspaceId(sub.notes);
  if (fromNotes) return fromNotes;
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data } = await supabase
    .from("entitlements")
    .select("workspace_id")
    .eq("razorpay_subscription_id", sub.id)
    .maybeSingle();
  return data?.workspace_id ? String(data.workspace_id) : null;
}

/** Direct reconciliation from Razorpay: the recovery path for any missed or failed webhook. */
export async function syncRazorpaySubscription(workspaceId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  try {
    const { data } = await supabase
      .from("entitlements")
      .select("*")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    const id = data?.razorpay_subscription_id ? String(data.razorpay_subscription_id) : null;
    if (!id) return false;
    if (isForeignActiveSubscription(data as Record<string, unknown>, "razorpay", id)) return false;
    const sub = await retrieveRazorpaySubscription(id);
    await writeEntitlement(
      workspaceId,
      razorpaySubscriptionToRow(sub, { cancelScheduled: cancelScheduledFor(data as Record<string, unknown>, sub) })
    );
    return true;
  } catch {
    return false;
  }
}

export async function applyRazorpayEvent(
  eventId: string,
  event: RazorpayEvent
): Promise<{ handled: boolean; status: "processed" | "skipped_duplicate" | "skipped_stale" | "error"; detail?: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { handled: false, status: "error", detail: "no db" };
  const createdAt = isoFromUnix(event.created_at);

  // Idempotency: insert-or-skip on (provider, event id); an errored earlier attempt is reprocessed.
  const { error: dupeError } = await supabase.from("billing_webhook_events").insert({
    provider: "razorpay",
    event_id: eventId,
    event_type: event.event,
    event_created_at: createdAt,
  });
  if (dupeError) {
    if (String(dupeError.code) === "23505") {
      const { data: prior } = await supabase
        .from("billing_webhook_events")
        .select("processing_status")
        .eq("provider", "razorpay")
        .eq("event_id", eventId)
        .maybeSingle();
      if (prior?.processing_status !== "error") return { handled: true, status: "skipped_duplicate" };
    } else {
      // Table missing (billing migration not applied): Razorpay access cannot be stored either.
      return { handled: false, status: "error", detail: "billing storage not migrated" };
    }
  }

  const markEvent = async (status: "processed" | "skipped_stale" | "error", workspaceId: string | null, error: string | null) => {
    await supabase
      .from("billing_webhook_events")
      .update({ processing_status: status, workspace_id: workspaceId, error })
      .eq("provider", "razorpay")
      .eq("event_id", eventId);
  };

  let workspaceId: string | null = null;
  try {
    const payloadSub = event.payload.subscription?.entity;
    if (!payloadSub?.id) {
      await markEvent("error", null, "no subscription on event");
      return { handled: false, status: "error", detail: "no subscription on event" };
    }
    // Always re-fetch: the payload is a signal, Razorpay's current record is the truth.
    const sub = await retrieveRazorpaySubscription(payloadSub.id);
    workspaceId = await workspaceIdForSubscription(sub);
    if (!workspaceId) {
      await markEvent("error", null, "workspace not resolved");
      return { handled: false, status: "error", detail: "workspace not resolved" };
    }

    // Ordering guard: an event older than the last applied one reconciles instead of applying.
    const { data: existing } = await supabase
      .from("entitlements")
      .select("*")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    // Another subscription (e.g. Stripe) currently grants access: record, never overwrite.
    if (isForeignActiveSubscription(existing as Record<string, unknown> | null, "razorpay", sub.id)) {
      await markEvent("skipped_stale", workspaceId, "another active subscription holds this workspace");
      return { handled: true, status: "skipped_stale" };
    }
    const lastApplied = existing?.last_razorpay_event_at ? Date.parse(String(existing.last_razorpay_event_at)) : 0;
    const cancelScheduled = cancelScheduledFor(existing as Record<string, unknown> | null, sub);
    if (createdAt && Date.parse(createdAt) < lastApplied) {
      await writeEntitlement(workspaceId, razorpaySubscriptionToRow(sub, { cancelScheduled }));
      await markEvent("skipped_stale", workspaceId, null);
      return { handled: true, status: "skipped_stale" };
    }

    const row: Record<string, unknown> = {
      ...razorpaySubscriptionToRow(sub, { cancelScheduled }),
      ...(createdAt ? { last_razorpay_event_at: createdAt } : {}),
      last_razorpay_event_id: eventId,
      ...(event.event === "subscription.charged" ? { last_payment_succeeded_at: new Date().toISOString() } : {}),
    };
    await writeEntitlement(workspaceId, row);

    if (event.event === "subscription.charged" && event.payload.payment?.entity) {
      await recordPayment(
        razorpayPayment(workspaceId, event.payload.payment.entity, {
          subscriptionId: sub.id,
          customerId: sub.customer_id ?? null,
          plan: row.plan,
          eventId,
        })
      );
    }
    await markEvent("processed", workspaceId, null);
    return { handled: true, status: "processed" };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "processing error";
    await markEvent("error", workspaceId, detail.slice(0, 500));
    return { handled: false, status: "error", detail };
  }
}

/**
 * payment.failed carries no subscription entity, only the payment. It is recorded in the ledger
 * when the workspace can be resolved from the payment notes or the customer id; access changes
 * arrive separately as subscription.pending / subscription.halted.
 */
export async function recordRazorpayFailedPayment(eventId: string, event: RazorpayEvent): Promise<void> {
  const payment = event.payload.payment?.entity;
  if (!payment?.id) return;
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  let workspaceId = notesWorkspaceId((payment.notes ?? null) as RazorpaySubscription["notes"]);
  if (!workspaceId && payment.customer_id) {
    const { data } = await supabase
      .from("entitlements")
      .select("workspace_id")
      .eq("razorpay_customer_id", payment.customer_id)
      .maybeSingle();
    workspaceId = data?.workspace_id ? String(data.workspace_id) : null;
  }
  if (!workspaceId) return;
  await recordPayment(
    razorpayPayment(workspaceId, payment, { subscriptionId: null, customerId: payment.customer_id ?? null, plan: null, eventId })
  );
}
