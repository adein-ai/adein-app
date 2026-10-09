// Read-only Recommendation Quality V2 fixture export.
//
//   set -a; . ./.env.local; set +a
//   VISIBILITY_V3_ENABLED=true npx tsx scripts/export-rec-fixtures.ts
//
// Writes client data only under dry-run/fixtures/, which is gitignored. It
// never inserts, updates, upserts, deletes or invokes a paid engine.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crawlPage, decodeEntities, stripHtml } from "@/lib/geo-audit/crawl";
import { getSiteAccess, siteFetchPolicy } from "@/lib/net/site-access";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { loadReportingScope } from "@/lib/visibility/v3/reporting-scope";

const OUTPUT_DIR = join(process.cwd(), "dry-run", "fixtures", "rec-quality");

interface PageSnapshot {
  requestedUrl: string;
  status: number | null;
  title: string;
  metaDescription: string;
  firstH1: string;
  headings: string[];
  jsonLdTypes: string[];
  mainListItemCount: number;
  hasCommerceMarkup: boolean;
  ogSiteName: string;
  wordCount: number;
  error: string | null;
}

function slug(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "brand";
}

function tagText(html: string, tag: string, cap = Number.POSITIVE_INFINITY): string[] {
  const matches = [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi"))];
  return matches
    .map((match) => decodeEntities(stripHtml(match[1] ?? "")))
    .map((value) => value.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, cap);
}

function attr(tag: string, name: string): string {
  return tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1]?.trim() ?? "";
}

function metaContent(html: string, key: string): string {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if ([attr(tag, "property"), attr(tag, "name")].some((name) => name.toLowerCase() === key.toLowerCase())) {
      return decodeEntities(attr(tag, "content"));
    }
  }
  return "";
}

function collectJsonLdTypes(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((item) => collectJsonLdTypes(item, out));
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const type = record["@type"];
  if (typeof type === "string" && type.trim()) out.add(type.trim());
  if (Array.isArray(type)) {
    type.filter((item): item is string => typeof item === "string").forEach((item) => out.add(item.trim()));
  }
  Object.values(record).forEach((item) => collectJsonLdTypes(item, out));
}

function jsonLdTypes(html: string): string[] {
  const out = new Set<string>();
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collectJsonLdTypes(JSON.parse(match[1] ?? "null"), out);
    } catch {
      // Invalid JSON-LD is evidence of no usable structured type, not a reason
      // to retain the page's full HTML in the client fixture.
    }
  }
  return [...out].filter(Boolean).sort();
}

function pageSnapshot(requestedUrl: string, page: Awaited<ReturnType<typeof crawlPage>>): PageSnapshot {
  const html = page.html ?? "";
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]
    ?? html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
    ?? html;
  return {
    requestedUrl,
    status: page.status,
    title: page.title,
    metaDescription: page.metaDescription,
    firstH1: tagText(html, "h1", 1)[0] ?? "",
    headings: [...tagText(html, "h2"), ...tagText(html, "h3")].slice(0, 40),
    jsonLdTypes: jsonLdTypes(html),
    mainListItemCount: [...main.matchAll(/<li\b/gi)].length,
    hasCommerceMarkup: /add[\s_-]*to[\s_-]*cart|itemprop=["']price["']|"price"\s*:|"offers"\s*:|product:price:amount/i.test(html),
    ogSiteName: metaContent(html, "og:site_name"),
    wordCount: page.wordCount,
    error: page.error,
  };
}

function failedSnapshot(requestedUrl: string, error: string): PageSnapshot {
  return {
    requestedUrl,
    status: null,
    title: "",
    metaDescription: "",
    firstH1: "",
    headings: [],
    jsonLdTypes: [],
    mainListItemCount: 0,
    hasCommerceMarkup: false,
    ogSiteName: "",
    wordCount: 0,
    error,
  };
}

async function fetchSnapshot(url: string): Promise<PageSnapshot> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return failedSnapshot(url, "invalid_url");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return failedSnapshot(url, "unsupported");
  const access = await getSiteAccess(url).catch(() => null);
  if (!access?.allowed) return failedSnapshot(url, access?.reason ?? "robots_unreachable");
  if (!access.allowsPath(url)) return failedSnapshot(url, "robots_blocked_path");
  const page = await crawlPage(url, siteFetchPolicy(url, access));
  return pageSnapshot(url, page);
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

async function main() {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const { data: workspaces, error: workspaceError } = await supabase
    .from("workspaces")
    .select("id, slug")
    .eq("status", "active")
    .order("created_at", { ascending: true });
  if (workspaceError) throw new Error(`Could not load active workspaces: ${workspaceError.message}`);

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const cache = new Map<string, Promise<PageSnapshot>>();
  const summary: Array<Record<string, string | number>> = [];
  const failures: string[] = [];

  for (const workspace of workspaces ?? []) {
    const workspaceId = String(workspace.id);
    try {
      const [{ data: brand, error: brandError }, { data: competitors, error: competitorsError }, { data: inventory, error: inventoryError }] = await Promise.all([
        supabase.from("brand_profiles").select("brand_name, website_url").eq("workspace_id", workspaceId).single(),
        supabase.from("competitors").select("company_name, website_url").eq("workspace_id", workspaceId).order("created_at", { ascending: true }),
        supabase.from("site_inventories").select("inventory").eq("workspace_id", workspaceId).maybeSingle(),
      ]);
      if (brandError || !brand) throw new Error(`brand profile: ${brandError?.message ?? "missing"}`);
      if (competitorsError) throw new Error(`competitors: ${competitorsError.message}`);
      if (inventoryError) throw new Error(`site inventory: ${inventoryError.message}`);

      const deps = defaultDeps({ supabase, now: () => new Date() });
      const loaded = await loadReportingScope(workspaceId, { deps, now: new Date(), publishedLimit: 2 });
      const samples = loaded.scope.current.samples.map((sample) => ({
        prompt: sample.prompt,
        topic: sample.topic,
        platform: sample.platform,
        brandMentioned: sample.brandMentioned,
        indeterminate: sample.indeterminate,
        sampledAt: sample.sampledAt,
        citedUrls: sample.citedUrls ?? [],
        competitorNames: sample.competitorNames ?? [],
        promptClass: sample.promptClass ?? "discovery",
      }));

      const citations = new Map<string, number>();
      for (const sample of samples) {
        for (const url of new Set(sample.citedUrls)) citations.set(url, (citations.get(url) ?? 0) + 1);
      }
      const topCited = [...citations.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 25);
      const pageSnapshots = await mapWithConcurrency(topCited, 4, async ([url, answerCount]) => {
        let pending = cache.get(url);
        if (!pending) {
          pending = fetchSnapshot(url);
          cache.set(url, pending);
        }
        return { answerCount, ...(await pending) };
      });

      const inventoryUrls = Array.isArray((inventory?.inventory as { urls?: unknown } | null)?.urls)
        ? ((inventory!.inventory as { urls: unknown[] }).urls).filter((url): url is string => typeof url === "string")
        : [];
      const brandName = String(brand.brand_name);
      const output = {
        exportedAt: new Date().toISOString(),
        workspaceId,
        reportingScope: {
          mode: loaded.scope.mode,
          label: loaded.scope.label,
          start: loaded.scope.current.start,
          end: loaded.scope.current.end,
          batchKey: loaded.scope.current.batchKey,
        },
        brand: { name: brandName, website: String(brand.website_url ?? "") },
        competitors: (competitors ?? []).map((row) => ({
          companyName: String(row.company_name),
          websiteUrl: row.website_url ? String(row.website_url) : null,
        })),
        samples,
        siteInventoryUrls: inventoryUrls,
        citedPageSnapshots: pageSnapshots,
      };
      const filename = `${slug(String(workspace.slug || brandName))}.json`;
      writeFileSync(join(OUTPUT_DIR, filename), JSON.stringify(output, null, 2) + "\n", "utf8");
      summary.push({ brand: brandName, samples: samples.length, citedPages: pageSnapshots.length, inventoryUrls: inventoryUrls.length, file: filename });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${workspaceId}: ${message}`);
      summary.push({ brand: String(workspace.slug ?? workspaceId), samples: 0, citedPages: 0, inventoryUrls: 0, file: `ERROR: ${message}` });
    }
  }

  console.table(summary);
  console.log(`Exported ${summary.length - failures.length}/${summary.length} active workspaces to ${OUTPUT_DIR}.`);
  if (failures.length) throw new Error(`Fixture export failed for ${failures.length} workspace(s): ${failures.join("; ")}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
