// Durable paid-operation journal. An unknown outcome keeps its reservation; it is never
// silently retried as a new purchase. Known results survive raw/run-row write failures.
import { loadWorkspaceControls } from "./admin-controls";
import { raiseAlert } from "./alerts";
import { fallbackBudgetGlobalUsd, fallbackBudgetPerWorkspaceUsd, globalMonthlySpendGuardUsd } from "./config";
import type { PipelineDeps } from "./deps";
import { StorageUnavailableError } from "./runs-store";
import type { CollectionMethod, RunRow, SpendEvent } from "./types";

export interface PaidOperation {
  key: string;
  workspaceId: string;
  runId: string;
  method: CollectionMethod | null;
  ceilingUsd: number;
}
export interface PaidJournal {
  read(key: string): Promise<{ ready: boolean; result: unknown } | null>;
  reserve(input: PaidOperation): Promise<{ created: boolean; ready: boolean; result: unknown } | null>;
  save(key: string, result: unknown, event: SpendEvent | null): Promise<void>;
  flush(): Promise<void>;
}

export class SpendBlockedError extends Error {
  constructor() { super("Paid operation blocked by budget reservation"); this.name = "SpendBlockedError"; }
}

export function createPaidJournal(getDb: () => PipelineDeps["supabase"]): PaidJournal {
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const db = getDb();
    if (!db) throw new StorageUnavailableError();
    const { data, error } = await db.rpc(name, args);
    if (error) throw new StorageUnavailableError("Paid-operation storage unavailable");
    return data;
  };
  return {
    async read(key) {
      const db = getDb();
      if (!db) throw new StorageUnavailableError();
      const { data, error } = await db.from("visibility_paid_operations").select("state, result").eq("operation_key", key).maybeSingle();
      if (error) throw new StorageUnavailableError("Paid-operation storage unavailable");
      return data ? { ready: data.state !== "reserved", result: data.result } : null;
    },
    async reserve(input) {
      // Operator-set per-brand cap (admin panel). Unreadable controls fail closed inside the helper.
      // The cap arguments are only sent when a cap exists, so code deployed ahead of the
      // admin-controls migration still matches the older 8-argument function.
      const controls = await loadWorkspaceControls(input.workspaceId, getDb());
      const capArgs = controls.capUsd !== null ? { p_workspace_cap: controls.capUsd, p_workspace_cap_since: controls.capSince } : {};
      const data = await rpc("visibility_v3_reserve_operation", {
        p_key: input.key, p_workspace: input.workspaceId, p_run: input.runId,
        p_method: input.method, p_ceiling: input.ceilingUsd,
        p_global_limit: globalMonthlySpendGuardUsd(), p_fallback_limit: fallbackBudgetGlobalUsd(),
        p_workspace_limit: fallbackBudgetPerWorkspaceUsd(),
        ...capArgs,
      });
      return data as { created: boolean; ready: boolean; result: unknown } | null;
    },
    async save(key, result, event) {
      await rpc("visibility_v3_save_operation", { p_key: key, p_result: result, p_event: event });
    },
    async flush() { await rpc("visibility_v3_flush_operations", {}); },
  };
}

/** Reservations are deliberately conservative per adapter invocation, including transport retries.
 * They constrain admission, not the vendor's billing system; unresolved calls retain the full hold.
 */
export function generationCeiling(promptText: string): number {
  return 1 + Buffer.byteLength(promptText, "utf8") * 0.00005;
}
export function analysisCeiling(answerText: string): number {
  return 0.05 + Buffer.byteLength(answerText, "utf8") * 0.000008;
}

export async function paidOperation<T>(
  run: RunRow, suffix: string, ceilingUsd: number, method: CollectionMethod | null,
  call: () => Promise<T>, eventFor: (result: T) => SpendEvent | null, deps: PipelineDeps
): Promise<T> {
  const key = `${run.id}:${suffix}`;
  const reservation = await deps.paidJournal.reserve({ key, workspaceId: run.workspace_id, runId: run.id, method, ceilingUsd });
  if (!reservation) throw new SpendBlockedError();
  if (reservation.ready) return reservation.result as T;
  if (!reservation.created) {
    await raiseAlert({ workspaceId: run.workspace_id, kind: "paid_operation_uncertain", severity: "critical",
      message: `Run ${run.id} has a paid operation requiring reconciliation. No replacement was purchased.`,
      context: { runId: run.id }, dedupeKey: `paid_uncertain:${key}` }, deps);
    throw new StorageUnavailableError("Paid operation outcome requires reconciliation");
  }
  // On any thrown vendor/transport error the reservation remains. A subsequent driver cannot rebuy it.
  let result: T;
  try { result = await call(); }
  catch {
    await raiseAlert({ workspaceId: run.workspace_id, kind: "paid_operation_uncertain", severity: "critical",
      message: "Vendor submission outcome is uncertain; budget remains reserved and no replacement is purchased.",
      context: { runId: run.id }, dedupeKey: `paid_uncertain:${key}` }, deps);
    throw new StorageUnavailableError("Paid operation outcome requires reconciliation");
  }
  const event = eventFor(result);
  if (event && event.costUsd > ceilingUsd) {
    await raiseAlert({ workspaceId: run.workspace_id, kind: "spend_reservation_exceeded", severity: "critical",
      message: "A vendor charge exceeded its conservative reservation. Review vendor pricing before more scans.",
      context: { runId: run.id, reservedUsd: ceilingUsd, actualUsd: event.costUsd }, dedupeKey: `spend_overrun:${key}` }, deps);
  }
  // Preserve the same result while retrying persistence; never repeat the paid call here.
  try { await deps.paidJournal.save(key, result, event); }
  catch { await deps.paidJournal.save(key, result, event); }
  try { await deps.paidJournal.flush(); }
  catch {
    await raiseAlert({ workspaceId: run.workspace_id, kind: "spend_accounting_pending", severity: "critical",
      message: "Paid results are saved; their spend ledger entries await reconciliation.",
      context: { runId: run.id }, dedupeKey: `spend_pending:${run.id}` }, deps);
  }
  return result;
}
