import { PLAN_MARKETS, PLAN_PROMPT_QUOTA, SCORECARD_WEEKLY_OPENS, type WorkspacePlan } from "@/lib/plan";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isDryRunReason } from "@/lib/visibility/v3/dry-run";
import { canRunOnDemand } from "@/lib/visibility/v3/budgets";
import { nextUtcMonthStart } from "@/lib/visibility/v3/hash";
import { AUDIT_RUNS_PER_MONTH, BRIEFS_PER_MONTH } from "@/lib/visibility/v3/plans";
import { recordPayment, stripeInvoicePayment } from "./payments";
import {
  planForPriceId,
  retrieveSubscription,
  type StripeEvent,
  type StripeSubscription,
} from "./stripe";

// Stripe is the source of truth; entitlements is a synchronized cache.
// Access precedence: paid Stripe subscription > valid manual trial > grace > locked.

export type AccessState =
  | "active"
  | "active_with_warning"
  | "active_until_period_end"
  | "locked";

export type Capability =
  | "run_scan"
  | "run_audit"
  | "refresh_opportunities"
  | "generate_brief"
  | "open_scorecard"
  | "add_prompt"
  | "use_ga4"
  | "run_collection"
  /** v3 Run Now batch; capped per UTC month by plan (counted per batch in visibility_runs). */
  | "run_on_demand"
  /** Adding a monitored country beyond the primary market. */
  | "add_market";

export interface CapabilitySnapshot {
  trackedPromptsLimit: number;
  weeklyScorecardOpens: number;
  auditRunsLimit: number;
  briefGenerationsLimit: number;
  canRunCollection: boolean;
  canUseGa4: boolean;
}

export interface WorkspaceAccess {
  active: boolean;
  accessState: AccessState;
  plan: WorkspacePlan;
  source: "stripe" | "razorpay" | "manual" | "none";
  stripeStatus: string | null;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  accessEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  enforcementAvailable: boolean;
  stripeCustomerId: string | null;
  /** Purchased engine add-ons (entitlements.addons jsonb string[]); [] when none or pre-migration. */
  addons: string[];
  /** entitlements.grant_reason starts with "dry-run": the subscription layer does not apply
      to this workspace (founder call 2026-09-29) and it never expires into a paywall. */
  isDryRun: boolean;
  /** A provider ever confirmed a payment (last_payment_succeeded_at). Distinguishes an abandoned
      checkout (still on the free trial) from a lapsed subscriber (not). */
  everPaid: boolean;
}

/** entitlements.addons is jsonb; anything but a list of non-empty strings reads as no add-ons. */
export function parseAddons(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const key = item.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function onDemandQuotaError(
  used: number,
  limit: number,
  access: Pick<WorkspaceAccess, "accessState" | "graceEndsAt">,
  now: Date = new Date(),
  daily?: { usedToday: number; dailyLimit: number }
): EntitlementError {
  const message = daily
    ? `You've started ${daily.usedToday} Run Now scans today, the daily limit is ${daily.dailyLimit}. Try again tomorrow.`
    : `You've used all ${limit} Run Now scans on your plan this month (${used} of ${limit}). The counter resets on ${nextUtcMonthStart(now)}.`;
  return {
    error: "quota_exhausted",
    message,
    accessState: access.accessState,
    graceEndsAt: access.graceEndsAt,
    upgradeUrl: "/app?section=workspace&tab=billing",
  };
}

const GRACE_DAYS = 7;

export function capabilitiesForPlan(plan: WorkspacePlan): CapabilitySnapshot {
  return {
    trackedPromptsLimit: PLAN_PROMPT_QUOTA[plan],
    weeklyScorecardOpens: SCORECARD_WEEKLY_OPENS[plan],
    auditRunsLimit: AUDIT_RUNS_PER_MONTH[plan],
    briefGenerationsLimit: BRIEFS_PER_MONTH[plan],
    canRunCollection: true,
    canUseGa4: true,
  };
}

/** PRD mapping: raw Stripe status + context → customer-facing access state. */
export function deriveAccessState(row: {
  stripe_status: string | null;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
  grace_ends_at: string | null;
  source: string;
  trial_ends_at: string | null;
  grant_reason?: unknown;
}, now: Date = new Date()): AccessState {
  // A dry-run brand is not a customer: it stays active whatever trial_ends_at says, so the
  // pilot never drops into "Subscribe to activate" mid-run.
  if (isDryRunReason(row.grant_reason)) return "active";
  if (row.source === "manual") {
    return row.trial_ends_at && new Date(row.trial_ends_at) > now ? "active" : "locked";
  }
  const status = row.stripe_status;
  const periodEnd = row.current_period_end ? new Date(row.current_period_end) : null;
  if (status === "active" || status === "trialing") {
    if (row.cancel_at_period_end && periodEnd && periodEnd > now) {
      return "active_until_period_end";
    }
    return "active";
  }
  if (status === "canceled") {
    return periodEnd && periodEnd > now ? "active_until_period_end" : "locked";
  }
  if (status === "past_due") {
    return row.grace_ends_at && new Date(row.grace_ends_at) > now
      ? "active_with_warning"
      : "locked";
  }
  // unpaid, incomplete, incomplete_expired, paused, null
  return "locked";
}

/**
 * True when the workspace's stored entitlement is a DIFFERENT subscription (other provider, or another
 * subscription id on the same provider) that still grants access. An event for any other
 * subscription must not overwrite it: a late Stripe retry for an old, lapsed subscription would
 * otherwise lock a customer now paying through Razorpay, and vice versa. Pure; access is derived
 * from the row, not read from the cached access_state.
 */
export function isForeignActiveSubscription(
  existing: Record<string, unknown> | null | undefined,
  provider: "stripe" | "razorpay",
  subscriptionId: string,
  now: Date = new Date()
): boolean {
  if (!existing) return false;
  const source = String(existing.source ?? "");
  const storedId =
    source === "stripe"
      ? existing.stripe_subscription_id
      : source === "razorpay"
        ? existing.razorpay_subscription_id
        : null;
  const sameSubscription = source === provider && (!storedId || String(storedId) === subscriptionId);
  if (sameSubscription) return false;
  const state = deriveAccessState(
    {
      stripe_status: (existing.stripe_status as string | null) ?? null,
      cancel_at_period_end: Boolean(existing.cancel_at_period_end),
      current_period_end: (existing.current_period_end as string | null) ?? null,
      grace_ends_at: (existing.grace_ends_at as string | null) ?? null,
      source,
      trial_ends_at: (existing.trial_ends_at as string | null) ?? null,
      grant_reason: existing.grant_reason,
    },
    now
  );
  // A manual pilot or dry-run grant may be replaced by a real subscription.
  if (source === "manual") return false;
  return state !== "locked";
}

function isActive(state: AccessState): boolean {
  return state !== "locked";
}

export async function getWorkspaceAccess(workspaceId: string): Promise<WorkspaceAccess> {
  const unavailable: WorkspaceAccess = {
    active: false,
    accessState: "locked",
    plan: "standard",
    source: "none",
    stripeStatus: null,
    trialEndsAt: null,
    graceEndsAt: null,
    accessEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    enforcementAvailable: false,
    stripeCustomerId: null,
    addons: [],
    isDryRun: false,
    everPaid: false,
  };
  const supabase = getSupabaseAdmin();
  if (!supabase) return unavailable;

  const { data, error } = await supabase
    .from("entitlements")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) return unavailable; // unreadable entitlement state cannot authorize paid work

  if (!data) {
    return {
      ...unavailable,
      active: false,
      accessState: "locked",
      enforcementAvailable: true,
    };
  }

  const now = new Date();
  const state = deriveAccessState(data, now);
  return {
    active: isActive(state),
    accessState: state,
    plan: (data.plan === "pro" ? "pro" : "standard") as WorkspacePlan,
    source:
      data.source === "stripe" || data.source === "razorpay" || data.source === "manual"
        ? (data.source as "stripe" | "razorpay" | "manual")
        : "none",
    stripeStatus: data.stripe_status ? String(data.stripe_status) : null,
    trialEndsAt: data.trial_ends_at ? String(data.trial_ends_at) : null,
    graceEndsAt: data.grace_ends_at ? String(data.grace_ends_at) : null,
    accessEndsAt: data.access_ends_at ? String(data.access_ends_at) : null,
    currentPeriodEnd: data.current_period_end ? String(data.current_period_end) : null,
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
    enforcementAvailable: true,
    stripeCustomerId: data.stripe_customer_id ? String(data.stripe_customer_id) : null,
    addons: parseAddons(data.addons),
    isDryRun: isDryRunReason(data.grant_reason),
    everPaid: Boolean(data.last_payment_succeeded_at),
  };
}

export interface EntitlementError {
  error: "subscription_required" | "quota_exhausted";
  message: string;
  accessState: AccessState;
  graceEndsAt: string | null;
  upgradeUrl: string;
}

/** Central server-side gate. Returns null when allowed. */
/** Monthly-capped capabilities: the count is taken from the table that records
    the action, so the meter in Billing and this gate can never disagree. */
const MONTHLY_CAPS: Partial<
  Record<
    Capability,
    { table: string; column: string; limit: (c: CapabilitySnapshot) => number; label: string }
  >
> = {
  run_audit: {
    table: "geo_audits",
    column: "created_at",
    limit: (c) => c.auditRunsLimit,
    label: "site audits",
  },
  generate_brief: {
    table: "opportunities",
    column: "brief_generated_at",
    limit: (c) => c.briefGenerationsLimit,
    label: "brief generations",
  },
};

export async function requireEntitlement(
  workspaceId: string,
  capability: Capability
): Promise<EntitlementError | null> {
  const access = await getWorkspaceAccess(workspaceId);
  // Unavailable entitlement storage never permits paid work.
  if (!access.active) {
    return {
      error: "subscription_required",
      message: "An active subscription is required for this action.",
      accessState: access.accessState,
      graceEndsAt: access.graceEndsAt,
      upgradeUrl: "/app?section=workspace&tab=billing",
    };
  }

  if (capability === "run_on_demand") {
    // Counted per batch in visibility_runs (UTC month) by the same function the
    // dashboard meter uses, so the gate and the meter can never disagree.
    const supabase = getSupabaseAdmin();
    if (!supabase) return null;
    const now = new Date();
    const quota = await canRunOnDemand(workspaceId, access.plan, { supabase, now: () => now });
    if (quota.allowed) return null;
    return onDemandQuotaError(
      quota.used,
      quota.limit,
      access,
      now,
      quota.reason === "daily" ? { usedToday: quota.usedToday, dailyLimit: quota.dailyLimit } : undefined
    );
  }

  if (capability === "add_market") {
    return addMarketError(workspaceId, access);
  }

  const cap = MONTHLY_CAPS[capability];
  if (!cap) return null;

  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const limit = cap.limit(capabilitiesForPlan(access.plan));
  if (!Number.isFinite(limit) || limit <= 0) return null;

  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  );
  const { count, error } = await supabase
    .from(cap.table)
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte(cap.column, monthStart.toISOString());
  // An unreadable counter must not lock a paying customer out of their plan.
  if (error) return null;
  if ((count ?? 0) < limit) return null;

  return {
    error: "quota_exhausted",
    message: `You've used all ${limit} ${cap.label} on your plan this month. The counter resets on the 1st.`,
    accessState: access.accessState,
    graceEndsAt: access.graceEndsAt,
    upgradeUrl: "/app?section=workspace&tab=billing",
  };
}

/** Markets currently monitored: the primary plus brand_profiles.markets extras. */
async function countMarkets(workspaceId: string): Promise<number> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return 1;
  try {
    const { data, error } = await supabase
      .from("brand_profiles")
      .select("market, markets")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error || !data) return 1;
    const primary = String(data.market ?? "US").toUpperCase();
    const extras = parseAddons(data.markets).map((m) => m.toUpperCase()).filter((m) => m !== primary);
    return 1 + new Set(extras).size;
  } catch {
    return 1; // column missing pre-migration: only the primary market exists
  }
}

async function addMarketError(
  workspaceId: string,
  access: Pick<WorkspaceAccess, "plan" | "accessState" | "graceEndsAt">
): Promise<EntitlementError | null> {
  const limit = PLAN_MARKETS[access.plan];
  const current = await countMarkets(workspaceId);
  if (current < limit) return null;
  return {
    error: "quota_exhausted",
    message:
      access.plan === "standard"
        ? "Standard includes one market. Upgrade to Pro to monitor up to 5 countries."
        : `Your plan monitors up to ${limit} markets.`,
    accessState: access.accessState,
    graceEndsAt: access.graceEndsAt,
    upgradeUrl: "/app?section=workspace&tab=billing",
  };
}

function subscriptionToRow(sub: StripeSubscription) {
  const price = sub.items?.data?.[0]?.price;
  const plan = price ? planForPriceId(price.id) : null;
  return {
    plan: plan ?? "standard",
    source: "stripe" as const,
    stripe_status: sub.status,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    stripe_price_id: price?.id ?? null,
    stripe_product_id: price?.product ?? null,
    billing_currency: sub.currency ?? null,
    billing_interval: price?.recurring?.interval ?? null,
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
    current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
    current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
    access_ends_at: new Date(sub.current_period_end * 1000).toISOString(),
    subscription_started_at: new Date(sub.start_date * 1000).toISOString(),
    last_synced_at: new Date().toISOString(),
  };
}

/**
 * The one writer of the entitlements cache, shared by Stripe and Razorpay. Throws when the write
 * fails so the webhook answers 500 and the provider retries; a silently dropped write left a paying
 * customer locked (or a cancelled one active) with nothing to show for it.
 */
export async function writeEntitlement(
  workspaceId: string,
  row: Record<string, unknown>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Entitlement storage unavailable");
  const { data: existing, error: readError } = await supabase
    .from("entitlements")
    .select("id, grace_started_at, grace_ends_at, last_payment_succeeded_at")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (readError) throw new Error(`entitlements read failed (${readError.code ?? "error"})`);

  const merged: Record<string, unknown> = { ...row };
  const status = String(row.stripe_status ?? "");
  if (status === "past_due") {
    // Grace set ONCE on first failure, never derived from updated_at.
    if (!existing?.grace_started_at) {
      const started = new Date();
      const ends = new Date(started);
      ends.setUTCDate(ends.getUTCDate() + GRACE_DAYS);
      merged.grace_started_at = started.toISOString();
      merged.grace_ends_at = ends.toISOString();
      merged.last_payment_failed_at = started.toISOString();
    }
  } else if (status === "active" || status === "trialing") {
    merged.grace_started_at = null;
    merged.grace_ends_at = null;
  }
  // A subscription that reached "active" has been paid for, even when invoice.paid arrived out of
  // order or was recovered by a sync: everPaid (and so "not a free-trial workspace") must not hang
  // on one event. Set once, never cleared.
  if (status === "active" && !merged.last_payment_succeeded_at && !existing?.last_payment_succeeded_at) {
    merged.last_payment_succeeded_at = new Date().toISOString();
  }

  const derived = deriveAccessState(
    {
      stripe_status: (merged.stripe_status as string) ?? null,
      cancel_at_period_end: Boolean(merged.cancel_at_period_end),
      current_period_end: (merged.current_period_end as string) ?? null,
      grace_ends_at:
        (merged.grace_ends_at as string) ?? existing?.grace_ends_at ?? null,
      source: String(merged.source ?? "stripe"),
      trial_ends_at: (merged.trial_ends_at as string) ?? null,
    },
    new Date()
  );
  merged.access_state = derived;

  const { error: writeError } = existing
    ? await supabase.from("entitlements").update(merged).eq("id", existing.id)
    : await supabase.from("entitlements").insert({ workspace_id: workspaceId, ...merged });
  if (writeError) throw new Error(`entitlements write failed (${writeError.code ?? "error"})`);

  // Sync the quota cache so all existing quota code keeps working.
  const plan = String(merged.plan ?? "standard");
  const { error: planError } = await supabase
    .from("workspaces")
    .update({ plan: plan === "pro" ? "pro" : "standard" })
    .eq("id", workspaceId);
  if (planError) throw new Error(`workspace plan write failed (${planError.code ?? "error"})`);
}

/** Direct reconciliation, the recovery path for any webhook failure. */
export async function syncStripeSubscription(workspaceId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  const { data } = await supabase
    .from("entitlements")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  const subscriptionId = data?.stripe_subscription_id
    ? String(data.stripe_subscription_id)
    : null;
  if (!subscriptionId) return false;
  // A leftover Stripe id must not overwrite a Razorpay subscription that grants access now.
  if (isForeignActiveSubscription(data as Record<string, unknown>, "stripe", subscriptionId)) return false;
  try {
    const sub = await retrieveSubscription(subscriptionId);
    await writeEntitlement(workspaceId, subscriptionToRow(sub));
    return true;
  } catch {
    return false;
  }
}

async function workspaceIdForEvent(object: Record<string, unknown>): Promise<string | null> {
  const metadata = (object.metadata ?? {}) as Record<string, unknown>;
  if (typeof metadata.workspace_id === "string" && metadata.workspace_id) {
    return metadata.workspace_id;
  }
  if (typeof object.client_reference_id === "string" && object.client_reference_id) {
    return object.client_reference_id;
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const customer = typeof object.customer === "string" ? object.customer : null;
  const subscription =
    typeof object.subscription === "string" ? object.subscription : null;
  if (subscription) {
    const { data } = await supabase
      .from("entitlements")
      .select("workspace_id")
      .eq("stripe_subscription_id", subscription)
      .maybeSingle();
    if (data?.workspace_id) return String(data.workspace_id);
  }
  if (customer) {
    const { data } = await supabase
      .from("entitlements")
      .select("workspace_id")
      .eq("stripe_customer_id", customer)
      .maybeSingle();
    if (data?.workspace_id) return String(data.workspace_id);
  }
  return null;
}

/**
 * Idempotent, order-aware event processing. Every path that changes access
 * re-fetches the subscription from Stripe (checkout completion is a sync
 * signal only, it never grants access by itself).
 */
export async function applyStripeEvent(event: StripeEvent): Promise<{
  handled: boolean;
  status: "processed" | "skipped_duplicate" | "skipped_stale" | "error";
  detail?: string;
}> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { handled: false, status: "error", detail: "no db" };

  // Idempotency: insert-or-skip on the event id.
  const { error: dupeError } = await supabase
    .from("stripe_webhook_events")
    .insert({
      stripe_event_id: event.id,
      event_type: event.type,
      event_created_at: new Date(event.created * 1000).toISOString(),
    });
  if (dupeError) {
    if (String(dupeError.code) === "23505") {
      // A delivery whose earlier attempt errored is Stripe's retry: process it again. Only a
      // completed (processed / skipped_stale) event is a true duplicate.
      const { data: prior } = await supabase
        .from("stripe_webhook_events")
        .select("processing_status")
        .eq("stripe_event_id", event.id)
        .maybeSingle();
      if (prior?.processing_status !== "error") {
        return { handled: true, status: "skipped_duplicate" };
      }
    }
    // Table missing pre-migration: continue without idempotency (fail-open).
  }

  try {
    const object = event.data.object;
    const workspaceId = await workspaceIdForEvent(object);
    if (!workspaceId) {
      return { handled: false, status: "error", detail: "workspace not resolved" };
    }

    // Ordering guard: ignore events older than the last applied one.
    const { data: existing } = await supabase
      .from("entitlements")
      .select("*")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    const lastApplied = existing?.last_stripe_event_created_at
      ? new Date(String(existing.last_stripe_event_created_at)).getTime()
      : 0;
    if (event.created * 1000 < lastApplied) {
      // Stale, reconcile from Stripe instead of applying blindly.
      await syncStripeSubscription(workspaceId);
      return { handled: true, status: "skipped_stale" };
    }

    // Resolve the subscription id, then ALWAYS re-fetch from Stripe.
    let subscriptionId: string | null = null;
    if (event.type.startsWith("customer.subscription.")) {
      subscriptionId = String(object.id ?? "") || null;
    } else if (typeof object.subscription === "string") {
      subscriptionId = object.subscription;
    }
    if (!subscriptionId) {
      return { handled: false, status: "error", detail: "no subscription on event" };
    }
    // Another subscription (e.g. Razorpay) currently grants access: record, never overwrite.
    if (isForeignActiveSubscription(existing as Record<string, unknown> | null, "stripe", subscriptionId)) {
      await supabase
        .from("stripe_webhook_events")
        .update({ processing_status: "skipped_stale", error: "another active subscription holds this workspace" })
        .eq("stripe_event_id", event.id);
      return { handled: true, status: "skipped_stale" };
    }

    const sub = await retrieveSubscription(subscriptionId);
    const row = {
      ...subscriptionToRow(sub),
      last_stripe_event_created_at: new Date(event.created * 1000).toISOString(),
      last_stripe_event_id: event.id,
      ...(event.type === "invoice.paid"
        ? { last_payment_succeeded_at: new Date().toISOString() }
        : {}),
    };
    await writeEntitlement(workspaceId, row);
    if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      await recordPayment(stripeInvoicePayment(workspaceId, event, row.plan));
    }
    // A retried event that errored before is now done.
    await supabase
      .from("stripe_webhook_events")
      .update({ processing_status: "processed", error: null })
      .eq("stripe_event_id", event.id)
      .eq("processing_status", "error");
    return { handled: true, status: "processed" };
  } catch (err) {
    const detail = err instanceof Error ? err.message : "processing error";
    await supabase
      .from("stripe_webhook_events")
      .update({ processing_status: "error", error: detail })
      .eq("stripe_event_id", event.id);
    return { handled: false, status: "error", detail };
  }
}
