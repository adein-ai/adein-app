import { parseUrlParts } from "@/lib/citations";
import { cosineSimilarity, embedTexts } from "@/lib/llm/embeddings";
import type { VisibilitySampleInput } from "@/lib/visibility/types";
import type { CannibalPair, CrawledPage } from "./types";

const SIMILARITY_THRESHOLD = 0.85;
const MIN_WORDS = 300;
const ALL_OPTIONS: CannibalPair["options"] = [
  "consolidate",
  "differentiate",
  "dismiss",
];

function canonicalPair(a: string, b: string): [string, string] {
  return a <= b ? [a, b] : [b, a];
}

/** Trigger A: 2+ owned URLs cited for the same prompt. */
export function detectCitationOverlap(
  samples: VisibilitySampleInput[],
  ownedDomains: string[]
): CannibalPair[] {
  const byPrompt = new Map<string, Set<string>>();
  for (const sample of samples) {
    if (sample.indeterminate) continue;
    for (const rawUrl of sample.citedUrls ?? []) {
      const parts = parseUrlParts(rawUrl);
      if (!parts) continue;
      const owned = ownedDomains.some(
        (d) => parts.domain === d || parts.domain.endsWith(`.${d}`)
      );
      if (!owned) continue;
      const key = sample.prompt.trim().toLowerCase();
      const set = byPrompt.get(key) ?? new Set<string>();
      set.add(parts.url);
      byPrompt.set(key, set);
    }
  }

  const pairs = new Map<string, CannibalPair>();
  for (const [prompt, urls] of byPrompt) {
    if (urls.size < 2) continue;
    const list = [...urls];
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const [urlA, urlB] = canonicalPair(list[i], list[j]);
        const key = `${urlA}|${urlB}`;
        if (!pairs.has(key)) {
          pairs.set(key, {
            urlA,
            urlB,
            trigger: "citation",
            prompt,
            options: ALL_OPTIONS,
          });
        }
      }
    }
  }
  return [...pairs.values()];
}

/** Trigger B: content embedding similarity ≥ 0.85 between own pages ≥300 words. */
export async function detectContentOverlap(
  pages: CrawledPage[]
): Promise<CannibalPair[]> {
  const eligible = pages.filter((p) => !p.error && p.wordCount >= MIN_WORDS);
  if (eligible.length < 2) return [];

  let embeddings: number[][];
  try {
    embeddings = await embedTexts(eligible.map((p) => p.text.slice(0, 6000)));
  } catch {
    return []; // embeddings unavailable — skip trigger B, never fail the audit
  }

  const pairs: CannibalPair[] = [];
  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      const similarity = cosineSimilarity(embeddings[i], embeddings[j]);
      if (similarity >= SIMILARITY_THRESHOLD) {
        const [urlA, urlB] = canonicalPair(eligible[i].url, eligible[j].url);
        pairs.push({
          urlA,
          urlB,
          trigger: "similarity",
          similarity: Math.round(similarity * 100) / 100,
          options: ALL_OPTIONS,
        });
      }
    }
  }
  return pairs;
}

export function mergeAndFilterPairs(
  citationPairs: CannibalPair[],
  contentPairs: CannibalPair[],
  dismissed: Array<{ urlA: string; urlB: string }>
): CannibalPair[] {
  const dismissedKeys = new Set(
    dismissed.map((d) => {
      const [a, b] = canonicalPair(d.urlA, d.urlB);
      return `${a}|${b}`;
    })
  );
  const merged = new Map<string, CannibalPair>();
  for (const pair of [...citationPairs, ...contentPairs]) {
    const key = `${pair.urlA}|${pair.urlB}`;
    if (dismissedKeys.has(key)) continue;
    // Citation trigger takes precedence in display (stronger signal).
    if (!merged.has(key) || pair.trigger === "citation") {
      merged.set(key, pair);
    }
  }
  return [...merged.values()];
}
