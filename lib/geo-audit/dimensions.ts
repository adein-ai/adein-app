import type {
  CrawledPage,
  DimensionCheck,
  DimensionKey,
  DimensionResult,
  Effort,
  EstimatedImpact,
  Severity,
} from "./types";

// Locked weights (GEOAudit_DeepDive): entity is LLM-scored separately.
export const DIMENSION_WEIGHTS: Record<DimensionKey, number> = {
  crawlability: 0.2,
  schema: 0.2,
  structure: 0.2,
  authority: 0.15,
  freshness: 0.1,
  entity: 0.15,
};

// Single rule registry (PRD): copy lives here, never in scoring logic.
export interface RuleMeta {
  issue: string;
  severity: Severity;
  effort: Effort;
  estimatedImpact: EstimatedImpact;
  recommendation: string;
  whyThisMatters: string;
}

export const RULE_REGISTRY: Record<string, RuleMeta> = {
  "crawl.status": {
    issue: "Page is unreachable or returns an error",
    severity: "high",
    effort: "Developer",
    estimatedImpact: "Very High",
    recommendation: "Fix the page so it returns HTTP 200",
    whyThisMatters: "AI crawlers skip pages they cannot load, so this page can never be cited.",
  },
  "crawl.speed": {
    issue: "Page responds slowly",
    severity: "medium",
    effort: "Developer",
    estimatedImpact: "Medium",
    recommendation: "Reduce server response time below 1.5s",
    whyThisMatters: "Slow pages are crawled less often and less deeply by AI bots.",
  },
  "crawl.bots": {
    issue: "AI bots are blocked in robots.txt",
    severity: "high",
    effort: "15 min",
    estimatedImpact: "Very High",
    recommendation: "Allow GPTBot, ClaudeBot and PerplexityBot in robots.txt",
    whyThisMatters: "Blocked AI crawlers cannot read your site, making citations impossible.",
  },
  "schema.jsonld": {
    issue: "No structured data (JSON-LD) found",
    severity: "high",
    effort: "1 hour",
    estimatedImpact: "High",
    recommendation: "Add JSON-LD structured data to the page",
    whyThisMatters: "AI models understand structured data better and are more likely to retrieve structured answers.",
  },
  "schema.richtype": {
    issue: "No Product/Article/FAQPage schema type",
    severity: "medium",
    effort: "1 hour",
    estimatedImpact: "High",
    recommendation: "Add a Product, Article or FAQPage JSON-LD block",
    whyThisMatters: "Rich schema types tell AI exactly what the page is about.",
  },
  "schema.fields": {
    issue: "Schema is missing key fields",
    severity: "medium",
    effort: "15 min",
    estimatedImpact: "Medium",
    recommendation: "Complete the schema (e.g. Product needs name + offers/description)",
    whyThisMatters: "Incomplete schema reduces how confidently AI can use the page.",
  },
  "structure.h1": {
    issue: "Missing or duplicated H1 heading",
    severity: "medium",
    effort: "5 min",
    estimatedImpact: "Medium",
    recommendation: "Use exactly one clear H1 on the page",
    whyThisMatters: "The H1 is the strongest signal of what a page is about for AI retrieval.",
  },
  "structure.h2": {
    issue: "Too few H2 subheadings",
    severity: "medium",
    effort: "15 min",
    estimatedImpact: "Medium",
    recommendation: "Break content into sections with at least two H2 headings",
    whyThisMatters: "Sectioned content is easier for AI to quote as a direct answer.",
  },
  "structure.hierarchy": {
    issue: "Heading levels skip (e.g. H1 → H3)",
    severity: "low",
    effort: "15 min",
    estimatedImpact: "Low",
    recommendation: "Keep heading levels sequential (H1 → H2 → H3)",
    whyThisMatters: "A clean outline helps AI parse the page structure correctly.",
  },
  "structure.lists": {
    issue: "No lists or tables on the page",
    severity: "low",
    effort: "15 min",
    estimatedImpact: "Medium",
    recommendation: "Add bullet lists or a comparison table",
    whyThisMatters: "AI answers frequently quote lists and tables verbatim.",
  },
  "authority.words": {
    issue: "Thin content (low word count)",
    severity: "medium",
    effort: "1 hour",
    estimatedImpact: "High",
    recommendation: "Expand the page to at least 500 words of useful content",
    whyThisMatters: "Thin pages rarely contain enough substance for AI to cite.",
  },
  "authority.refs": {
    issue: "No external references",
    severity: "low",
    effort: "15 min",
    estimatedImpact: "Low",
    recommendation: "Link to 2+ credible external sources",
    whyThisMatters: "References signal trustworthy, well-researched content.",
  },
  "authority.date": {
    issue: "No visible publish or update date",
    severity: "low",
    effort: "5 min",
    estimatedImpact: "Low",
    recommendation: "Show a publish/updated date on the page",
    whyThisMatters: "AI prefers content it can date when answering time-sensitive questions.",
  },
  "freshness.header": {
    issue: "No Last-Modified header",
    severity: "low",
    effort: "Developer",
    estimatedImpact: "Low",
    recommendation: "Serve a Last-Modified header",
    whyThisMatters: "Freshness headers tell crawlers the content is maintained.",
  },
  "freshness.content": {
    issue: "Content appears outdated",
    severity: "low",
    effort: "15 min",
    estimatedImpact: "Medium",
    recommendation: "Refresh the content and update the visible date",
    whyThisMatters: "AI assistants prefer recent sources for recommendations.",
  },
  "entity.naming": {
    issue: "Brand/product not clearly named on the page",
    severity: "high",
    effort: "15 min",
    estimatedImpact: "Very High",
    recommendation: "Name the brand and product explicitly in the first 200 words and a heading",
    whyThisMatters: "A page that never names the brand cannot be linked to it in AI answers.",
  },
};

function check(id: string, passed: boolean, points: number, max: number): DimensionCheck {
  return { id, passed, points: passed ? points : 0, max };
}

function sum(checks: DimensionCheck[]): number {
  const total = checks.reduce((a, c) => a + c.points, 0);
  return Math.max(0, Math.min(100, total));
}

export function scoreCrawlability(
  page: CrawledPage,
  keyBotsStatus: "allowed" | "partial" | "blocked"
): DimensionResult {
  const okStatus = page.status === 200;
  const checks = [
    check("crawl.status", okStatus, 30, 30),
    check(
      "crawl.speed",
      page.elapsedMs > 0 && page.elapsedMs < 1500,
      30,
      30
    ),
    { ...check("crawl.bots", keyBotsStatus === "allowed", 40, 40) },
  ];
  // Partial bot access earns half credit.
  if (keyBotsStatus === "partial") checks[2] = { ...checks[2], points: 20 };
  // Slow-but-under-3s earns partial speed credit.
  if (page.elapsedMs >= 1500 && page.elapsedMs < 3000) checks[1] = { ...checks[1], points: 20 };
  else if (page.elapsedMs >= 3000 && page.elapsedMs < 8000) checks[1] = { ...checks[1], points: 10 };
  return { score: sum(checks), checks };
}

const RICH_TYPES = ["Product", "Article", "FAQPage", "HowTo", "Organization", "BreadcrumbList"];

function extractJsonLd(html: string): unknown[] {
  const blocks: unknown[] = [];
  for (const match of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      blocks.push(JSON.parse(match[1]));
    } catch {
      // invalid JSON-LD counts as absent
    }
  }
  return blocks;
}

function findRichType(blocks: unknown[]): { type: string; node: Record<string, unknown> } | null {
  const nodes: unknown[] = [];
  for (const block of blocks) {
    if (Array.isArray(block)) nodes.push(...block);
    else if (block && typeof block === "object") {
      nodes.push(block);
      const graph = (block as Record<string, unknown>)["@graph"];
      if (Array.isArray(graph)) nodes.push(...graph);
    }
  }
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const record = node as Record<string, unknown>;
    const typeRaw = record["@type"];
    const types = Array.isArray(typeRaw) ? typeRaw : [typeRaw];
    for (const t of types) {
      if (typeof t === "string" && RICH_TYPES.includes(t)) {
        return { type: t, node: record };
      }
    }
  }
  return null;
}

function richTypeComplete(type: string, node: Record<string, unknown>): boolean {
  if (type === "Product") return Boolean(node.name && (node.offers || node.description));
  if (type === "Article") return Boolean(node.headline && (node.datePublished || node.dateModified));
  if (type === "FAQPage") return Array.isArray(node.mainEntity) && node.mainEntity.length > 0;
  return true;
}

export function scoreSchema(page: CrawledPage): DimensionResult {
  const blocks = page.html ? extractJsonLd(page.html) : [];
  const hasJsonLd = blocks.length > 0;
  const rich = findRichType(blocks);
  const complete = rich ? richTypeComplete(rich.type, rich.node) : false;
  const checks = [
    check("schema.jsonld", hasJsonLd, 40, 40),
    check("schema.richtype", Boolean(rich), 30, 30),
    check("schema.fields", complete, 30, 30),
  ];
  return { score: sum(checks), checks };
}

export function scoreStructure(page: CrawledPage): DimensionResult {
  const html = page.html ?? "";
  const h1s = [...html.matchAll(/<h1[\s>]/gi)].length;
  const h2s = [...html.matchAll(/<h2[\s>]/gi)].length;
  const headingLevels = [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => Number(m[1]));
  let hierarchyOk = true;
  for (let i = 1; i < headingLevels.length; i += 1) {
    if (headingLevels[i] > headingLevels[i - 1] + 1) {
      hierarchyOk = false;
      break;
    }
  }
  const hasList = /<[uo]l[\s>]/i.test(html);
  const hasTable = /<table[\s>]/i.test(html);

  const h1Check = check("structure.h1", h1s === 1, 25, 25);
  if (h1s > 1) h1Check.points = 10;
  const checks = [
    h1Check,
    check("structure.h2", h2s >= 2, 25, 25),
    check("structure.hierarchy", hierarchyOk && headingLevels.length > 0, 20, 20),
    check("structure.lists", hasList || hasTable, 30, 30),
  ];
  if (hasList && hasTable) checks[3].points = 30;
  else if (hasList || hasTable) checks[3].points = 15;
  checks[3].passed = hasList || hasTable;
  return { score: sum(checks), checks };
}

const DATE_PATTERN =
  /\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+20\d{2}\b/i;

export function scoreAuthority(page: CrawledPage): DimensionResult {
  const words = page.wordCount;
  const wordCheck = check("authority.words", words >= 1000, 40, 40);
  if (words >= 500 && words < 1000) wordCheck.points = 30;
  else if (words >= 300 && words < 500) wordCheck.points = 15;
  wordCheck.passed = words >= 300;

  let pageDomain = "";
  try {
    pageDomain = new URL(page.url).hostname.replace(/^www\./, "");
  } catch {
    // keep empty
  }
  const externalLinks = page.html
    ? [...page.html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)]
        .map((m) => {
          try {
            return new URL(m[1]).hostname.replace(/^www\./, "");
          } catch {
            return "";
          }
        })
        .filter(
          (d) =>
            d &&
            d !== pageDomain &&
            !/facebook|instagram|twitter|x\.com|linkedin|youtube|pinterest/.test(d)
        )
    : [];
  const distinctExternal = new Set(externalLinks).size;
  const refCheck = check("authority.refs", distinctExternal >= 2, 30, 30);
  if (distinctExternal === 1) refCheck.points = 15;

  const hasDate =
    (page.html ?? "").includes("datePublished") ||
    /<time[\s>]/i.test(page.html ?? "") ||
    DATE_PATTERN.test(page.text.slice(0, 4000));

  const checks = [wordCheck, refCheck, check("authority.date", hasDate, 30, 30)];
  return { score: sum(checks), checks };
}

export function scoreFreshness(page: CrawledPage, now: Date = new Date()): DimensionResult {
  const lastModified = page.headers["last-modified"];
  let headerCheck = check("freshness.header", false, 40, 40);
  if (lastModified) {
    const modified = new Date(lastModified);
    const ageDays = (now.getTime() - modified.getTime()) / 86_400_000;
    if (Number.isFinite(ageDays)) {
      headerCheck = check("freshness.header", true, 40, 40);
      if (ageDays > 365) headerCheck.points = 10;
      else if (ageDays > 180) headerCheck.points = 25;
    }
  }

  const recentYear = now.getUTCFullYear();
  // Dates commonly live in the intro or the footer — check both ends.
  const textHead = page.text.slice(0, 4000) + " " + page.text.slice(-2000);
  const hasRecentDate =
    textHead.includes(String(recentYear)) || textHead.includes(String(recentYear - 1));
  const contentCheck = check("freshness.content", hasRecentDate, 40, 40);
  const updatedMarker = /updated|last reviewed|revised/i.test(textHead);
  const checks = [headerCheck, contentCheck, check("freshness.updated", updatedMarker, 20, 20)];
  return { score: sum(checks), checks };
}

export function bulkScore(dims: Partial<Record<DimensionKey, DimensionResult>>): number {
  const weighted =
    (dims.crawlability?.score ?? 0) * DIMENSION_WEIGHTS.crawlability +
    (dims.schema?.score ?? 0) * DIMENSION_WEIGHTS.schema +
    (dims.structure?.score ?? 0) * DIMENSION_WEIGHTS.structure +
    (dims.authority?.score ?? 0) * DIMENSION_WEIGHTS.authority +
    (dims.freshness?.score ?? 0) * DIMENSION_WEIGHTS.freshness;
  return Math.round((weighted / 0.85) * 10) / 10;
}

export function fullScore(
  dims: Partial<Record<DimensionKey, DimensionResult>>,
  entityScore: number
): number {
  const weighted =
    (dims.crawlability?.score ?? 0) * DIMENSION_WEIGHTS.crawlability +
    (dims.schema?.score ?? 0) * DIMENSION_WEIGHTS.schema +
    (dims.structure?.score ?? 0) * DIMENSION_WEIGHTS.structure +
    (dims.authority?.score ?? 0) * DIMENSION_WEIGHTS.authority +
    (dims.freshness?.score ?? 0) * DIMENSION_WEIGHTS.freshness +
    entityScore * DIMENSION_WEIGHTS.entity;
  return Math.round(weighted * 10) / 10;
}
