// Payment ledger (billing_payments): one row per provider payment, written from verified webhooks
// only. The ledger records what happened; it never grants or revokes access (entitlements does).
import { getSupabaseAdmin } from "@/lib/supabase/server";

export type PaymentProvider = "stripe" | "razorpay";
export type PaymentStatus = "succeeded" | "failed" | "pending" | "refunded";

export interface PaymentRecord {
  workspaceId: string;
  provider: PaymentProvider;
  providerPaymentId: string;
  providerSubscriptionId: string | null;
  providerCustomerId: string | null;
  status: PaymentStatus;
  /** Smallest currency unit; null when the provider did not say (never a guessed 0). */
  amountMinor: number | null;
  currency: string | null;
  plan: "standard" | "pro" | null;
  failureReason: string | null;
  paidAt: string | null;
  sourceEventId: string | null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function int(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

function currency(value: unknown): string | null {
  const c = str(value)?.toUpperCase() ?? null;
  return c && /^[A-Z]{3}$/.test(c) ? c : null;
}

function planOf(value: unknown): "standard" | "pro" | null {
  return value === "pro" ? "pro" : value === "standard" ? "standard" : null;
}

function iso(unixSeconds: unknown): string | null {
  return typeof unixSeconds === "number" && Number.isFinite(unixSeconds) && unixSeconds > 0
    ? new Date(unixSeconds * 1000).toISOString()
    : null;
}

/** Stripe invoice.paid / invoice.payment_failed → a ledger row. Null when the event has no invoice id. */
export function stripeInvoicePayment(
  workspaceId: string,
  event: { id: string; type: string; data: { object: Record<string, unknown> } },
  plan: unknown
): PaymentRecord | null {
  const invoice = event.data.object;
  const id = str(invoice.id);
  if (!id) return null;
  const paid = event.type === "invoice.paid";
  const transitions = (invoice.status_transitions ?? {}) as Record<string, unknown>;
  const lastError = (invoice.last_finalization_error ?? null) as Record<string, unknown> | null;
  return {
    workspaceId,
    provider: "stripe",
    providerPaymentId: id,
    providerSubscriptionId: str(invoice.subscription),
    providerCustomerId: str(invoice.customer),
    status: paid ? "succeeded" : "failed",
    amountMinor: paid ? int(invoice.amount_paid) : int(invoice.amount_due),
    currency: currency(invoice.currency),
    plan: planOf(plan),
    failureReason: paid ? null : str(lastError?.message) ?? "Payment failed",
    paidAt: paid ? iso(transitions.paid_at) ?? new Date().toISOString() : null,
    sourceEventId: event.id,
  };
}

/** Razorpay payment entity → a ledger row. Null when there is no payment id. */
export function razorpayPayment(
  workspaceId: string,
  payment: {
    id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    error_description?: string | null;
    created_at?: number;
    customer_id?: string | null;
  } | null | undefined,
  context: { subscriptionId: string | null; customerId: string | null; plan: unknown; eventId: string | null }
): PaymentRecord | null {
  const id = str(payment?.id);
  if (!payment || !id) return null;
  const status: PaymentStatus =
    payment.status === "captured"
      ? "succeeded"
      : payment.status === "failed"
        ? "failed"
        : payment.status === "refunded"
          ? "refunded"
          : "pending";
  return {
    workspaceId,
    provider: "razorpay",
    providerPaymentId: id,
    providerSubscriptionId: context.subscriptionId,
    providerCustomerId: str(payment.customer_id) ?? context.customerId,
    status,
    amountMinor: int(payment.amount),
    currency: currency(payment.currency),
    plan: planOf(context.plan),
    failureReason: status === "failed" ? str(payment.error_description) ?? "Payment failed" : null,
    paidAt: status === "succeeded" ? iso(payment.created_at) ?? new Date().toISOString() : null,
    sourceEventId: context.eventId,
  };
}

/**
 * Upsert one ledger row on (provider, provider_payment_id). Never throws: a ledger write must not
 * fail the access sync it rides on. Before the billing migration the table does not exist; the
 * error is logged (fixed code only) and access still syncs.
 */
export async function recordPayment(record: PaymentRecord | null): Promise<boolean> {
  if (!record) return false;
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;
  try {
    const { error } = await supabase.from("billing_payments").upsert(
      {
        workspace_id: record.workspaceId,
        provider: record.provider,
        provider_payment_id: record.providerPaymentId,
        provider_subscription_id: record.providerSubscriptionId,
        provider_customer_id: record.providerCustomerId,
        status: record.status,
        amount_minor: record.amountMinor,
        currency: record.currency,
        plan: record.plan,
        failure_reason: record.failureReason,
        paid_at: record.paidAt,
        source_event_id: record.sourceEventId,
      },
      { onConflict: "provider,provider_payment_id" }
    );
    if (error) {
      console.error(JSON.stringify({ event: "billing_payment_record_failed", provider: record.provider, code: error.code ?? null }));
      return false;
    }
    return true;
  } catch {
    console.error(JSON.stringify({ event: "billing_payment_record_failed", provider: record.provider, code: null }));
    return false;
  }
}

export interface PaymentRow {
  provider: PaymentProvider;
  status: PaymentStatus;
  amountMinor: number | null;
  currency: string | null;
  plan: "standard" | "pro" | null;
  paidAt: string | null;
  createdAt: string;
  failureReason: string | null;
}

/** Latest payments for the Billing page. Null when unreadable (pre-migration): the UI shows "—". */
export async function listPayments(workspaceId: string, limit = 12): Promise<PaymentRow[] | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("billing_payments")
    .select("provider, status, amount_minor, currency, plan, paid_at, created_at, failure_reason")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return null;
  return (data ?? []).map((row) => ({
    provider: row.provider === "razorpay" ? "razorpay" : "stripe",
    status: (["succeeded", "failed", "pending", "refunded"].includes(String(row.status))
      ? row.status
      : "pending") as PaymentStatus,
    amountMinor: typeof row.amount_minor === "number" ? row.amount_minor : row.amount_minor == null ? null : Number(row.amount_minor),
    currency: row.currency ? String(row.currency) : null,
    plan: planOf(row.plan),
    paidAt: row.paid_at ? String(row.paid_at) : null,
    createdAt: String(row.created_at),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
  }));
}
