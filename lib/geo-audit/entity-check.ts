import { completeJson } from "@/lib/llm/complete";
import type { CrawledPage, EntityCheckResult } from "./types";

const FAST_MODEL =
  process.env.ANTHROPIC_FAST_MODEL?.trim() || "claude-haiku-4-5-20251001";

const MIN_WORDS = 50;

export async function checkEntity(
  page: CrawledPage,
  brandName: string,
  aliases: string[]
): Promise<EntityCheckResult | null> {
  if (page.wordCount < MIN_WORDS || !page.text) return null;

  const system = `You audit whether a web page clearly identifies a brand for AI-search visibility. Never use em dashes (—) in any text you write; use commas, periods or colons.
Score how clearly the page names the brand "${brandName}"${
    aliases.length > 0 ? ` (aliases: ${aliases.join(", ")})` : ""
  } and its products.
Rubric: brand in title/H1 area = strong; brand in first 200 words = good; specific product names in body = good; brand only in footer/nav or absent = weak.
Respond ONLY with JSON: {"score": 0-100, "confidence": 0-100 (how sure you are), "finding": "one sentence on how the brand appears", "fix": "one concrete edit to improve entity clarity", "evidence": "short quote or location proving the finding"}`;

  const user = `URL: ${page.url}\nTitle: ${page.title}\nPage text (excerpt):\n${page.text.slice(0, 3000)}`;

  try {
    const raw = await completeJson<Record<string, unknown>>({
      system,
      user,
      model: FAST_MODEL,
      maxTokens: 300,
      temperature: 0.1,
    });
    const clamp = (v: unknown, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : fallback;
    };
    return {
      score: clamp(raw.score, 50),
      confidence: clamp(raw.confidence, 60),
      finding: String(raw.finding ?? "").slice(0, 300),
      fix: String(raw.fix ?? "").slice(0, 300),
      evidence: String(raw.evidence ?? "").slice(0, 300),
    };
  } catch {
    return null;
  }
}
