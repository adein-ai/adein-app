import { fetchRaw } from "./crawl";
import type { PageAuditResult } from "./types";
import { siteFetchPolicy, type SiteAccess } from "@/lib/net/site-access";

/**
 * llms.txt generation (locked): $0 templating from crawl metadata, ranked by
 * authority + freshness. Customer downloads and uploads to their site root.
 */
export function generateLlmsTxt(
  pages: PageAuditResult[],
  brandName: string,
  description: string
): string {
  const ranked = [...pages]
    .filter((page) => !page.fetchError && page.title)
    .sort((a, b) => {
      const scoreOf = (p: PageAuditResult) =>
        (p.dimensions.authority?.score ?? 0) + (p.dimensions.freshness?.score ?? 0);
      return scoreOf(b) - scoreOf(a);
    })
    .slice(0, 20);

  const lines: string[] = [`# ${brandName}`];
  if (description) lines.push("", `> ${description}`);
  lines.push("", "## Key pages", "");
  for (const page of ranked) {
    const desc = page.metaDescription || page.title;
    lines.push(`- [${page.title}](${page.url}): ${desc}`);
  }
  lines.push("");
  return lines.join("\n");
}

export async function detectLlmsTxt(
  websiteUrl: string,
  access?: SiteAccess
): Promise<{ detected: boolean; detectedAt: string | null }> {
  try {
    const origin = new URL(websiteUrl).origin;
    const result = await fetchRaw(`${origin}/llms.txt`, siteFetchPolicy(websiteUrl, access));
    const detected =
      !("error" in result) &&
      result.status === 200 &&
      result.body.trim().length > 0 &&
      !/^\s*</.test(result.body); // an HTML 404 page is not an llms.txt
    return { detected, detectedAt: detected ? new Date().toISOString() : null };
  } catch {
    return { detected: false, detectedAt: null };
  }
}
