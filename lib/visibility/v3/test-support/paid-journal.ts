import { fallbackBudgetGlobalUsd, fallbackBudgetPerWorkspaceUsd, globalMonthlySpendGuardUsd } from "../config";
import type { PipelineDeps } from "../deps";
import type { PaidJournal, PaidOperation } from "../paid-work";
import type { SpendEvent } from "../types";

/** Test implementation of transactional admission; no vendor or database connections. */
export function fakePaidJournal(getDeps: () => PipelineDeps): PaidJournal {
  const operations = new Map<string, PaidOperation & { ready: boolean; result: unknown; event: SpendEvent | null; published: boolean }>();
  // Serialize admission across await points, as the PostgreSQL advisory transaction lock does.
  let admission: Promise<unknown> = Promise.resolve();
  let publication: Promise<void> = Promise.resolve();
  return {
    async read(key) {
      const op = operations.get(key);
      return op ? { ready: op.ready, result: op.result } : null;
    },
    reserve(input) {
      const next = admission.then(async () => {
        const existing = operations.get(input.key);
        if (existing) return { created: false, ready: existing.ready, result: existing.result };
        const summary = await getDeps().monthlySpend(undefined, getDeps().now());
        const workspace = await getDeps().monthlySpend(input.workspaceId, getDeps().now());
        if (!summary || !workspace) return null;
        const rows = [...operations.values()];
        const cost = (r: typeof rows[number]) => r.event?.costUsd ?? r.ceilingUsd;
        const sum = (filter: (r: typeof rows[number]) => boolean) => rows.filter(filter).reduce((s,r) => s + cost(r),0);
        const total = Math.max(summary.totalUsd, sum(r => r.published)) + sum(r => !r.published);
        const fallback = Math.max(summary.byMethod.api_fallback ?? 0, sum(r => r.published && r.method === "api_fallback")) + sum(r => !r.published && r.method === "api_fallback");
        const own = Math.max(workspace.byMethod.api_fallback ?? 0, sum(r => r.published && r.method === "api_fallback" && r.workspaceId === input.workspaceId)) + sum(r => !r.published && r.method === "api_fallback" && r.workspaceId === input.workspaceId);
        if (total + input.ceilingUsd > globalMonthlySpendGuardUsd() || (input.method === "api_fallback" &&
          (fallback + input.ceilingUsd > fallbackBudgetGlobalUsd() || own + input.ceilingUsd > fallbackBudgetPerWorkspaceUsd()))) return null;
        operations.set(input.key, { ...input, ready: false, result: null, event: null, published: false });
        return { created: true, ready: false, result: null };
      });
      admission = next.catch(() => undefined);
      return next;
    },
    async save(key, result, event) {
      const op = operations.get(key);
      if (!op) throw new Error("operation missing");
      if (op.published) return;
      if (result !== null) op.result = structuredClone(result);
      if (event !== null) op.event = { ...event };
      op.ready = true;
    },
    flush() {
      const work = publication.then(async () => {
      for (const op of operations.values()) {
        if (!op.ready || !op.event || op.published) continue;
        if ((op.event.costUsd > 0 || op.event.inputTokens > 0 || op.event.outputTokens > 0) && !await getDeps().recordSpend(op.event)) throw new Error("ledger unavailable");
        op.published = true;
      }
      });
      publication = work.catch(() => undefined);
      return work;
    },
  };
}
