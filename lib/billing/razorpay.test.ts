import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { deriveAccessState } from "./entitlements";
import { razorpayPayment, stripeInvoicePayment } from "./payments";
import { mapRazorpayStatus, verifyRazorpaySignature } from "./razorpay";
import { razorpaySubscriptionToRow } from "./razorpay-entitlements";

const SECRET = "test_webhook_secret";
const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body).digest("hex");

test("Razorpay signature: valid, tampered, wrong secret, malformed, missing", () => {
  const body = JSON.stringify({ event: "subscription.charged" });
  assert.equal(verifyRazorpaySignature(body, sign(body), SECRET), true);
  assert.equal(verifyRazorpaySignature(body, sign(body).toUpperCase(), SECRET), true);
  assert.equal(verifyRazorpaySignature(`${body} `, sign(body), SECRET), false);
  assert.equal(verifyRazorpaySignature(body, sign(body, "other"), SECRET), false);
  assert.equal(verifyRazorpaySignature(body, "not-hex", SECRET), false);
  assert.equal(verifyRazorpaySignature(body, null, SECRET), false);
  assert.equal(verifyRazorpaySignature(body, sign(body), ""), false);
});

test("Razorpay status maps onto the shared access rule", () => {
  const now = new Date("2026-12-05T00:00:00Z");
  const future = "2027-01-05T00:00:00.000Z";
  const past = "2026-11-05T00:00:00.000Z";
  const state = (status: string, periodEnd: string | null, grace: string | null = null) =>
    deriveAccessState(
      {
        stripe_status: mapRazorpayStatus(status),
        cancel_at_period_end: status === "cancelled",
        current_period_end: periodEnd,
        grace_ends_at: grace,
        source: "razorpay",
        trial_ends_at: null,
      },
      now
    );
  assert.equal(state("active", future), "active");
  assert.equal(state("pending", future, future), "active_with_warning");
  assert.equal(state("pending", future, past), "locked");
  assert.equal(state("halted", future), "locked");
  assert.equal(state("cancelled", future), "active_until_period_end");
  assert.equal(state("cancelled", past), "locked");
  assert.equal(state("created", null), "locked");
  assert.equal(state("authenticated", null), "locked");
  assert.equal(state("expired", null), "locked");
});

test("subscription row carries plan, provider ids and the period from Razorpay", () => {
  process.env.RAZORPAY_PLAN_PRO = "plan_pro_test";
  const row = razorpaySubscriptionToRow({
    id: "sub_1",
    plan_id: "plan_pro_test",
    customer_id: "cust_1",
    status: "active",
    current_start: 1764892800,
    current_end: 1767571200,
    ended_at: null,
    start_at: 1764892800,
    charge_at: 1767571200,
  });
  assert.equal(row.plan, "pro");
  assert.equal(row.source, "razorpay");
  assert.equal(row.stripe_status, "active");
  assert.equal(row.razorpay_subscription_id, "sub_1");
  assert.equal(row.current_period_end, new Date(1767571200 * 1000).toISOString());
  assert.equal(row.cancel_at_period_end, false);
});

test("ledger rows: amounts in minor units, unknown amounts stay null, never 0", () => {
  const ok = razorpayPayment(
    "ws",
    { id: "pay_1", amount: 240000, currency: "inr", status: "captured", created_at: 1764892800 },
    { subscriptionId: "sub_1", customerId: "cust_1", plan: "standard", eventId: "evt" }
  );
  assert.equal(ok?.status, "succeeded");
  assert.equal(ok?.amountMinor, 240000);
  assert.equal(ok?.currency, "INR");
  const unknown = razorpayPayment("ws", { id: "pay_2", status: "failed" }, { subscriptionId: null, customerId: null, plan: null, eventId: null });
  assert.equal(unknown?.amountMinor, null);
  assert.equal(unknown?.status, "failed");
  assert.equal(razorpayPayment("ws", { amount: 1 }, { subscriptionId: null, customerId: null, plan: null, eventId: null }), null);

  const invoice = stripeInvoicePayment(
    "ws",
    { id: "evt_1", type: "invoice.paid", data: { object: { id: "in_1", amount_paid: 2900, currency: "usd", subscription: "sub_s", customer: "cus_s", status_transitions: { paid_at: 1764892800 } } } },
    "standard"
  );
  assert.equal(invoice?.status, "succeeded");
  assert.equal(invoice?.amountMinor, 2900);
  assert.equal(invoice?.currency, "USD");
  assert.equal(invoice?.paidAt, new Date(1764892800 * 1000).toISOString());
});

test("a webhook never overwrites a different subscription that still grants access", async () => {
  const { isForeignActiveSubscription } = await import("./entitlements");
  const now = new Date("2026-12-05T00:00:00Z");
  const activeRazorpay = {
    source: "razorpay",
    razorpay_subscription_id: "sub_rzp",
    stripe_subscription_id: "sub_old_stripe",
    stripe_status: "active",
    cancel_at_period_end: false,
    current_period_end: "2027-01-05T00:00:00.000Z",
  };
  assert.equal(isForeignActiveSubscription(activeRazorpay, "stripe", "sub_old_stripe", now), true);
  assert.equal(isForeignActiveSubscription(activeRazorpay, "razorpay", "sub_rzp", now), false);
  assert.equal(isForeignActiveSubscription(activeRazorpay, "razorpay", "sub_other", now), true);
  // A locked row from the other provider may be replaced.
  assert.equal(isForeignActiveSubscription({ ...activeRazorpay, stripe_status: "unpaid" }, "stripe", "sub_new", now), false);
  // Manual pilots and empty rows never block a real subscription.
  assert.equal(isForeignActiveSubscription({ source: "manual", trial_ends_at: "2027-01-01T00:00:00Z" }, "stripe", "x", now), false);
  assert.equal(isForeignActiveSubscription(null, "stripe", "x", now), false);
});

test("a confirmed cycle-end cancel is carried only while the same subscription stays active", async () => {
  const { cancelScheduledFor } = await import("./razorpay-entitlements");
  const sub = { id: "sub_1", plan_id: "p", customer_id: null, status: "active", current_start: null, current_end: null, ended_at: null, start_at: null, charge_at: null };
  const stored = { cancel_at_period_end: true, razorpay_subscription_id: "sub_1" };
  assert.equal(cancelScheduledFor(stored, sub), true);
  assert.equal(cancelScheduledFor(stored, { ...sub, id: "sub_2" }), false);
  assert.equal(cancelScheduledFor(stored, { ...sub, status: "halted" }), false);
  assert.equal(cancelScheduledFor({ ...stored, cancel_at_period_end: false }, sub), false);
  assert.equal(cancelScheduledFor(null, sub), false);
});
