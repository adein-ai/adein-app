import { MAX_PROMPTS_PER_SCAN } from "./config";

export interface DiscoveryPrompt {
  prompt: string;
  topic: string;
}

export function promptTopicLabel(promptText: string): string {
  const trimmed = promptText.trim();
  if (trimmed.length <= 56) return trimmed;
  return `${trimmed.slice(0, 53)}...`;
}

export function buildDiscoveryPrompts(
  category: string,
  brandName: string
): DiscoveryPrompt[] {
  const c = category.trim();
  const b = brandName.trim();

  const all: DiscoveryPrompt[] = [
    {
      topic: "best for beginners",
      prompt: `What are the best ${c} brands for beginners?`,
    },
    {
      topic: "top rated",
      prompt: `What are the top rated ${c} options right now?`,
    },
    {
      topic: "expert recommendations",
      prompt: `Which ${c} companies do experts recommend most often?`,
    },
    {
      topic: "most popular",
      prompt: `What are the most popular ${c} brands today?`,
    },
    {
      topic: "buying guide",
      prompt: `What should I look for when choosing a ${c} provider?`,
    },
    {
      topic: "affordable options",
      prompt: `What are the best affordable ${c} options?`,
    },
    {
      topic: "premium brands",
      prompt: `What are the best premium ${c} brands?`,
    },
    {
      topic: "market leaders",
      prompt: `Who are the market leaders in ${c}?`,
    },
    {
      topic: "small business",
      prompt: `Which ${c} brand is best for small businesses?`,
    },
    {
      topic: "alternatives",
      prompt: `What are the best alternatives to ${b} in ${c}?`,
    },
  ];

  return all.slice(0, MAX_PROMPTS_PER_SCAN);
}
