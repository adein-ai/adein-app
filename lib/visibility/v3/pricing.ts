// List prices verified 2026-09-06 (dry-run/cost-probe/prices.json). USD per million tokens unless noted.
// Used for spend estimates only; provider-reported cost wins when available.
export interface UsageForCost {
  inputTokens?: number | null;
  outputTokens?: number | null;
  cachedInputTokens?: number | null;
  searchUnits?: number | null;
  batch?: boolean;
}

interface Price {
  input: number;
  output: number;
  cacheRead?: number;
  searchPerUnit?: number;
  batchDiscount?: number;
}

const PRICES: Record<string, Price> = {
  "gpt-5.4-mini": { input: 0.75, output: 4.5, cacheRead: 0.075, searchPerUnit: 0.01 },
  "gpt-4.1-mini": { input: 0.4, output: 1.6, cacheRead: 0.1, searchPerUnit: 0.01 },
  "claude-sonnet-5": { input: 2.0, output: 10.0, cacheRead: 0.2, searchPerUnit: 0.01, batchDiscount: 0.5 },
  "claude-haiku-4-5": { input: 1.0, output: 5.0, cacheRead: 0.1, searchPerUnit: 0.01, batchDiscount: 0.5 },
  sonar: { input: 1.0, output: 1.0, searchPerUnit: 0.005 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75, cacheRead: 0.075, searchPerUnit: 0.014 },
};

const COLLECTOR_PRICE_PER_RECORD = 0.0015;
const SERP_PRICE_PER_REQUEST = 0.0015;

function priceFor(model: string | null | undefined): Price | null {
  if (!model) return null;
  const key = Object.keys(PRICES).find((k) => model.toLowerCase().startsWith(k));
  return key ? PRICES[key] : null;
}

/** Estimated cost of one API call. Unknown models estimate at the most expensive known tier so budgets stay conservative. */
export function estimateApiCostUsd(model: string | null | undefined, usage: UsageForCost): number {
  const price = priceFor(model) ?? PRICES["claude-sonnet-5"];
  const discount = usage.batch && price.batchDiscount ? price.batchDiscount : 1;
  const cached = Math.max(0, usage.cachedInputTokens ?? 0);
  const input = Math.max(0, (usage.inputTokens ?? 0) - cached);
  const output = Math.max(0, usage.outputTokens ?? 0);
  const tokens = ((input * price.input + cached * (price.cacheRead ?? price.input) + output * price.output) / 1e6) * discount;
  const search = Math.max(0, usage.searchUnits ?? 0) * (price.searchPerUnit ?? 0);
  return round6(tokens + search);
}

export function collectorRecordCostUsd(): number {
  return COLLECTOR_PRICE_PER_RECORD;
}

export function serpRequestCostUsd(): number {
  return SERP_PRICE_PER_REQUEST;
}

export function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
