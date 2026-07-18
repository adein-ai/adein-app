import { applyStripeEvent } from "@/lib/billing/entitlements";
import {
  HANDLED_EVENTS,
  verifyStripeSignature,
  type StripeEvent,
} from "@/lib/billing/stripe";
import { NextResponse } from "next/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (!event?.id || !event?.type) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  if (!HANDLED_EVENTS.has(event.type)) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const result = await applyStripeEvent(event);
  // Always 200 on handled/skipped so Stripe doesn't hammer retries for
  // conditions that won't change; 500 only on genuine processing errors.
  if (result.status === "error") {
    return NextResponse.json({ error: result.detail ?? "processing error" }, { status: 500 });
  }
  return NextResponse.json({ received: true, status: result.status });
}
