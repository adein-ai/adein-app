export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
export const MAX_PROMPTS_PER_SCAN = 10;
export const MAX_TOKENS_PER_PROMPT = 400;
export const OPENAI_CONCURRENCY = 3;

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
