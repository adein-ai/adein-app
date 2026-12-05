import {
  applyRazorpayEvent,
  recordRazorpayFailedPayment,
} from "@/lib/billing/razorpay-entitlements";
import {
  RAZORPAY_HANDLED_EVENTS,
  verifyRazorpaySignature,
  type RazorpayEvent,
} from "@/lib/billing/razorpay";
import { createHash } from "crypto";
import { NextResponse } from "next/server";

export const maxDuration = 60;

// Razorpay webhook: Settings → Webhooks → https://<app>/api/billing/razorpay/webhook with the
// subscription.* events and payment.failed, secret in RAZORPAY_WEBHOOK_SECRET.
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!verifyRazorpaySignature(rawBody, request.headers.get("x-razorpay-signature"), secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: RazorpayEvent;
  try {
    event = JSON.parse(rawBody) as RazorpayEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (!event?.event || !event.payload) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }
  // Razorpay sends a unique id per event in this header; the body hash is the fallback key so a
  // redelivery of the same body is still recognised.
  const eventId =
    request.headers.get("x-razorpay-event-id")?.trim() ||
    `body:${createHash("sha256").update(rawBody).digest("hex")}`;

  if (event.event === "payment.failed") {
    await recordRazorpayFailedPayment(eventId, event);
    return NextResponse.json({ received: true });
  }
  if (!RAZORPAY_HANDLED_EVENTS.has(event.event)) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const result = await applyRazorpayEvent(eventId, event);
  // 200 on handled or skipped so Razorpay does not retry what will not change; 500 on a real
  // processing error so it does.
  if (result.status === "error") {
    console.error(JSON.stringify({ event: "razorpay_webhook_error", type: event.event }));
    return NextResponse.json({ error: "processing error" }, { status: 500 });
  }
  return NextResponse.json({ received: true, status: result.status });
}
