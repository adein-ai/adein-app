import { createHmac, timingSafeEqual } from "crypto";

// Raw-fetch Razorpay client (no SDK), the same shape as stripe.ts. Razorpay is the source of truth
// for a Razorpay subscription: nothing here grants access; it only talks to Razorpay. Access is
// written by applyRazorpayEvent / syncRazorpaySubscription in razorpay-entitlements.ts.

const RAZORPAY_API = "https://api.razorpay.com/v1";
/** Monthly plans billed for up to 10 years; the customer or we cancel long before. */
const SUBSCRIPTION_TOTAL_COUNT = 120;

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export function razorpayPlanIdForPlan(plan: "standard" | "pro"): string | null {
  const id =
    plan === "standard" ? process.env.RAZORPAY_PLAN_STANDARD?.trim() : process.env.RAZORPAY_PLAN_PRO?.trim();
  return id || null;
}

export function planForRazorpayPlanId(planId: string | null | undefined): "standard" | "pro" | null {
  if (!planId) return null;
  if (planId === process.env.RAZORPAY_PLAN_STANDARD?.trim()) return "standard";
  if (planId === process.env.RAZORPAY_PLAN_PRO?.trim()) return "pro";
  return null;
}

async function razorpayRequest<T>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<T> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured");
  const res = await fetch(`${RAZORPAY_API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) {
    throw new Error(data.error?.description ?? `Razorpay request failed (${res.status})`);
  }
  return data;
}

export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  customer_id: string | null;
  status: string;
  current_start: number | null;
  current_end: number | null;
  ended_at: number | null;
  start_at: number | null;
  charge_at: number | null;
  short_url?: string | null;
  notes?: Record<string, unknown> | unknown[] | null;
}

export async function retrieveRazorpaySubscription(id: string): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`);
}

/** Hosted checkout: the subscription's short_url is Razorpay's own payment page (no client script). */
export async function createRazorpaySubscription(input: {
  workspaceId: string;
  plan: "standard" | "pro";
  email: string;
}): Promise<{ id: string; url: string }> {
  const planId = razorpayPlanIdForPlan(input.plan);
  if (!planId) throw new Error(`No Razorpay plan configured for ${input.plan}`);
  const sub = await razorpayRequest<RazorpaySubscription>("POST", "/subscriptions", {
    plan_id: planId,
    total_count: SUBSCRIPTION_TOTAL_COUNT,
    quantity: 1,
    customer_notify: 1,
    notes: { workspace_id: input.workspaceId, plan: input.plan, ...(input.email ? { email: input.email } : {}) },
  });
  if (!sub.short_url) throw new Error("Razorpay did not return a payment link");
  return { id: sub.id, url: sub.short_url };
}

/** Cancel at the end of the paid cycle (the customer keeps what they paid for). */
export async function cancelRazorpaySubscriptionAtCycleEnd(id: string): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>("POST", `/subscriptions/${encodeURIComponent(id)}/cancel`, {
    cancel_at_cycle_end: 1,
  });
}

/**
 * Razorpay webhook signature: hex HMAC-SHA256 of the raw body with the webhook secret, sent in
 * X-Razorpay-Signature. Timing-safe; rejects a missing or malformed header.
 */
export function verifyRazorpaySignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const candidate = signatureHeader.trim();
  if (!/^[0-9a-f]{64}$/i.test(candidate)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(candidate.toLowerCase(), "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Razorpay subscription status → the Stripe-equivalent status the shared access mapping
 * (deriveAccessState) understands, so both providers lock and unlock by one rule.
 *   active → active · pending (charge failed, retrying) → past_due (grace) · halted → unpaid ·
 *   cancelled / completed → canceled (access until the paid period ends) · paused → paused ·
 *   expired → incomplete_expired · created / authenticated (not charged yet) → incomplete.
 */
export function mapRazorpayStatus(status: string | null | undefined): string {
  switch (status) {
    case "active":
      return "active";
    case "pending":
      return "past_due";
    case "halted":
      return "unpaid";
    case "cancelled":
    case "completed":
      return "canceled";
    case "paused":
      return "paused";
    case "expired":
      return "incomplete_expired";
    default:
      return "incomplete";
  }
}

export interface RazorpayEvent {
  event: string;
  created_at: number;
  payload: {
    subscription?: { entity: RazorpaySubscription };
    payment?: {
      entity: {
        id: string;
        amount?: number;
        currency?: string;
        status?: string;
        error_description?: string | null;
        created_at?: number;
        customer_id?: string | null;
        notes?: Record<string, unknown> | unknown[] | null;
      };
    };
  };
}

export const RAZORPAY_HANDLED_EVENTS = new Set([
  "subscription.authenticated",
  "subscription.activated",
  "subscription.charged",
  "subscription.pending",
  "subscription.halted",
  "subscription.cancelled",
  "subscription.completed",
  "subscription.paused",
  "subscription.resumed",
  "subscription.updated",
]);

export async function validateRazorpayConfig(): Promise<{ ok: boolean; problems: string[] }> {
  const problems: string[] = [];
  if (!process.env.RAZORPAY_KEY_ID?.trim()) problems.push("RAZORPAY_KEY_ID missing");
  if (!process.env.RAZORPAY_KEY_SECRET?.trim()) problems.push("RAZORPAY_KEY_SECRET missing");
  if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) problems.push("RAZORPAY_WEBHOOK_SECRET missing");
  for (const plan of ["standard", "pro"] as const) {
    const planId = razorpayPlanIdForPlan(plan);
    if (!planId) {
      problems.push(`RAZORPAY_PLAN_${plan.toUpperCase()} missing`);
      continue;
    }
    if (razorpayConfigured()) {
      try {
        await razorpayRequest("GET", `/plans/${encodeURIComponent(planId)}`);
      } catch (err) {
        problems.push(`${plan} plan lookup failed: ${err instanceof Error ? err.message : "error"}`);
      }
    }
  }
  return { ok: problems.length === 0, problems };
}
