import { createHmac, timingSafeEqual } from "crypto";
import { resolveAppOriginFromEnv } from "@/lib/auth-origin";

// Raw-fetch Stripe client (no SDK). Stripe is the source of truth —
// nothing here grants access; it only talks to Stripe.

const STRIPE_API = "https://api.stripe.com/v1";
const SIGNATURE_TOLERANCE_SECONDS = 300;

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function priceIdForPlan(plan: "standard" | "pro"): string | null {
  const id =
    plan === "standard"
      ? process.env.STRIPE_PRICE_STANDARD?.trim()
      : process.env.STRIPE_PRICE_PRO?.trim();
  return id || null;
}

export function planForPriceId(priceId: string): "standard" | "pro" | null {
  if (priceId === process.env.STRIPE_PRICE_STANDARD?.trim()) return "standard";
  if (priceId === process.env.STRIPE_PRICE_PRO?.trim()) return "pro";
  return null;
}

async function stripeRequest<T>(
  method: "GET" | "POST",
  path: string,
  form?: Record<string, string>
): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("Stripe is not configured");
  const res = await fetch(`${STRIPE_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data.error?.message ?? `Stripe request failed (${res.status})`);
  }
  return data;
}

export interface StripeSubscription {
  id: string;
  status: string;
  customer: string;
  cancel_at_period_end: boolean;
  canceled_at: number | null;
  current_period_start: number;
  current_period_end: number;
  start_date: number;
  currency?: string;
  items: {
    data: Array<{
      price: { id: string; product: string; recurring?: { interval?: string } };
    }>;
  };
}

export async function retrieveSubscription(id: string): Promise<StripeSubscription> {
  return stripeRequest<StripeSubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`);
}

export async function listSubscriptionsForCustomer(
  customerId: string
): Promise<StripeSubscription[]> {
  const data = await stripeRequest<{ data: StripeSubscription[] }>(
    "GET",
    `/customers/${encodeURIComponent(customerId)}/subscriptions?status=all&limit=10`
  );
  return data.data ?? [];
}

export async function findOrCreateCustomer(
  workspaceId: string,
  email: string,
  existingCustomerId?: string | null
): Promise<string> {
  if (existingCustomerId) return existingCustomerId;
  const search = await stripeRequest<{ data: Array<{ id: string }> }>(
    "GET",
    `/customers/search?query=${encodeURIComponent(`metadata['workspace_id']:'${workspaceId}'`)}`
  );
  if (search.data?.[0]?.id) return search.data[0].id;
  const customer = await stripeRequest<{ id: string }>("POST", "/customers", {
    email,
    "metadata[workspace_id]": workspaceId,
  });
  return customer.id;
}

export async function createCheckoutSession(input: {
  workspaceId: string;
  customerId: string;
  plan: "standard" | "pro";
  appOrigin?: string;
}): Promise<string> {
  const priceId = priceIdForPlan(input.plan);
  if (!priceId) throw new Error(`No Stripe price configured for ${input.plan}`);
  const appUrl = resolveAppOriginFromEnv() ?? input.appOrigin;
  if (!appUrl) throw new Error("App URL is not configured (set NEXT_PUBLIC_APP_URL)");
  const session = await stripeRequest<{ url: string }>("POST", "/checkout/sessions", {
    mode: "subscription",
    customer: input.customerId,
    client_reference_id: input.workspaceId,
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    allow_promotion_codes: "true",
    success_url: `${appUrl}/app?section=workspace&tab=billing&checkout=success`,
    cancel_url: `${appUrl}/app?section=workspace&tab=billing&checkout=cancelled`,
    "subscription_data[metadata][workspace_id]": input.workspaceId,
  });
  return session.url;
}

export async function createPortalSession(
  customerId: string,
  appOrigin?: string
): Promise<string> {
  const appUrl = resolveAppOriginFromEnv() ?? appOrigin;
  if (!appUrl) throw new Error("App URL is not configured (set NEXT_PUBLIC_APP_URL)");
  const session = await stripeRequest<{ url: string }>(
    "POST",
    "/billing_portal/sessions",
    { customer: customerId, return_url: `${appUrl}/app?section=workspace&tab=billing&portal=return` }
  );
  return session.url;
}

/**
 * Timing-safe Stripe-Signature verification. Parses ALL v1 signatures and
 * accepts if any matches; enforces timestamp tolerance; rejects malformed
 * headers. Returns the verified timestamp or null.
 */
export function verifyStripeSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!signatureHeader) return false;
  let timestamp: number | null = null;
  const v1Signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const [key, value] = part.split("=", 2).map((s) => s?.trim());
    if (!key || !value) continue;
    if (key === "t") {
      const parsed = Number.parseInt(value, 10);
      if (Number.isFinite(parsed)) timestamp = parsed;
    } else if (key === "v1") {
      v1Signatures.push(value);
    }
  }
  if (timestamp === null || v1Signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  return v1Signatures.some((candidate) => {
    const candidateBuffer = Buffer.from(candidate, "utf8");
    return (
      candidateBuffer.length === expectedBuffer.length &&
      timingSafeEqual(candidateBuffer, expectedBuffer)
    );
  });
}

export interface StripeEvent {
  id: string;
  type: string;
  created: number;
  data: { object: Record<string, unknown> };
}

export const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
]);

/** Startup/diagnostic config validation, never trust env names alone. */
export async function validateStripeConfig(): Promise<{
  ok: boolean;
  problems: string[];
}> {
  const problems: string[] = [];
  if (!stripeConfigured()) problems.push("STRIPE_SECRET_KEY missing");
  if (!process.env.STRIPE_WEBHOOK_SECRET?.trim()) problems.push("STRIPE_WEBHOOK_SECRET missing");
  for (const plan of ["standard", "pro"] as const) {
    const priceId = priceIdForPlan(plan);
    if (!priceId) {
      problems.push(`STRIPE_PRICE_${plan.toUpperCase()} missing`);
      continue;
    }
    if (stripeConfigured()) {
      try {
        const price = await stripeRequest<{
          recurring?: { interval?: string };
          currency?: string;
          active?: boolean;
        }>("GET", `/prices/${encodeURIComponent(priceId)}`);
        if (!price.recurring) problems.push(`${plan} price is not recurring`);
        if (price.active === false) problems.push(`${plan} price is inactive`);
      } catch (err) {
        problems.push(
          `${plan} price lookup failed: ${err instanceof Error ? err.message : "error"}`
        );
      }
    }
  }
  return { ok: problems.length === 0, problems };
}
