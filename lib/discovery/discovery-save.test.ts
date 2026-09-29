import assert from "node:assert/strict";
import test from "node:test";
import { CLASSIFY_BATCH_SIZE, classifyCandidatesDetailed, type Classification } from "./classify.ts";
import { insertCandidates } from "./runner.ts";

const brand = { brandName: "d'you", industry: "skincare", productTerms: ["serum"], audience: "" };

function modelled(prompts: string[]): Map<string, Classification> {
  return new Map(
    prompts.map((p) => [
      p,
      { brandRelevance: 0.9, brandRelevanceReason: "model", intent: "commercial", funnelStage: "consideration", category: "Demand Signals", coreEntity: null, modifiers: [] } as Classification,
    ])
  );
}

test("classification runs in batches, so a long list never becomes one oversized call", async () => {
  const prompts = Array.from({ length: 45 }, (_, i) => `best moisturiser for dry skin ${i}`);
  const sizes: number[] = [];
  const result = await classifyCandidatesDetailed(prompts, brand, async (batch) => {
    sizes.push(batch.length);
    return modelled(batch);
  });
  assert.deepEqual(sizes, [CLASSIFY_BATCH_SIZE, CLASSIFY_BATCH_SIZE, CLASSIFY_BATCH_SIZE]);
  assert.equal(result.fallbackCount, 0);
  assert.equal([...result.classifications.values()].every((c) => c.brandRelevance === 0.9), true);
});

test("a failed batch falls back on its own and is counted; the other batches keep the model's scores", async () => {
  const prompts = Array.from({ length: 30 }, (_, i) => `best moisturiser for dry skin ${i}`);
  let call = 0;
  const result = await classifyCandidatesDetailed(prompts, brand, async (batch) => (call++ === 0 ? null : modelled(batch)));
  assert.equal(result.fallbackCount, CLASSIFY_BATCH_SIZE);
  assert.equal(result.classifications.get(prompts[0])?.brandRelevanceReason, "Heuristic estimate, AI classification unavailable this run.");
  assert.equal(result.classifications.get(prompts[29])?.brandRelevance, 0.9);
});

test("a prompt the model skipped is scored by the fallback and counted", async () => {
  const prompts = ["a serum question", "a cleanser question"];
  const result = await classifyCandidatesDetailed(prompts, brand, async () => modelled(["a serum question"]));
  assert.equal(result.fallbackCount, 1);
});

function fakeClient(responses: Array<{ code?: string } | null>) {
  const calls: number[] = [];
  return {
    calls,
    from: () => ({
      insert: async (rows: Array<Record<string, unknown>>) => {
        calls.push(rows.length);
        const error = responses.shift() ?? null;
        return { error };
      },
    }),
  };
}

test("candidates are saved with a plain insert and the count is what was saved", async () => {
  const client = fakeClient([null]);
  assert.deepEqual(await insertCandidates(client, [{ a: 1 }, { a: 2 }]), { count: 2, error: null });
  assert.deepEqual(client.calls, [2]);
});

test("a unique clash retries row by row and skips only the clashing row", async () => {
  const client = fakeClient([{ code: "23505" }, null, { code: "23505" }, null]);
  assert.deepEqual(await insertCandidates(client, [{ a: 1 }, { a: 2 }, { a: 3 }]), { count: 2, error: null });
  assert.deepEqual(client.calls, [3, 1, 1, 1]);
});

test("any other save error is reported, never counted as surfaced", async () => {
  const client = fakeClient([{ code: "42P10" }]);
  assert.deepEqual(await insertCandidates(client, [{ a: 1 }]), { count: 0, error: "42P10" });
});
