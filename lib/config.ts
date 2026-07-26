export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
export const ANTHROPIC_MODEL =
  process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-6";
export const MAX_PROMPTS_PER_SCAN = 10;
// 400 truncated the richer B1 analysis JSON (per-competitor objects) mid-array.
// 900 fits: ~120 for the summary + ~8 competitor objects + urls, with headroom.
export const MAX_TOKENS_PER_PROMPT = 900;

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// Concurrency drives scan wall-clock directly: a 20-prompt × 2-platform scan
// is 40 sequential calls (~5s each), so concurrency 1 meant >3 minutes — past
// Vercel's 60s Hobby ceiling and near the 300s Pro one. 5 keeps us inside
// standard rate limits (429s are retried anyway) and lands scans around 45s.
export const OPENAI_CONCURRENCY = parsePositiveInt(
  process.env.OPENAI_CONCURRENCY,
  5
);

export const OPENAI_MAX_RETRIES = parsePositiveInt(
  process.env.OPENAI_MAX_RETRIES,
  3
);

export const ANTHROPIC_MAX_RETRIES = parsePositiveInt(
  process.env.ANTHROPIC_MAX_RETRIES,
  OPENAI_MAX_RETRIES
);

export const ANTHROPIC_CONCURRENCY = parsePositiveInt(
  process.env.ANTHROPIC_CONCURRENCY,
  OPENAI_CONCURRENCY
);

export function getOpenAIApiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!key) {
    throw new Error("OpenAI API key is not configured on the server");
  }
  if (!key.startsWith("sk-") && !key.startsWith("sk-proj-")) {
    throw new Error("OpenAI API key format looks invalid");
  }
  return key;
}

export function getAnthropicApiKey(): string {
  const key = process.env.ANTHROPIC_API_KEY?.trim() ?? "";
  if (!key) {
    throw new Error("Anthropic API key is not configured on the server");
  }
  if (!key.startsWith("sk-ant-")) {
    throw new Error("Anthropic API key format looks invalid");
  }
  return key;
}
