// Read-only preview of grounded recommendations for one workspace.
// Runs the full refresh pipeline with persist=false: reads stored scans and the
// public site, writes NOTHING to the database. Optional --facts runs fact
// extraction (one Haiku call per changed page, about $0.01) without saving.
//
//   set -a; . ./.env.local; set +a
//   npx tsx scripts/preview-recs.ts <workspace-uuid> <out-dir> [--facts]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureFacts } from "@/lib/briefs/facts";
import { refreshOpportunities } from "@/lib/opportunities/refresh";
import { CONTROL_LABEL_TEXT, REC_TYPES, fixStepsFor } from "@/lib/opportunities/rec-types";
import { FAILURE_TEXT } from "@/lib/opportunities/grounding/validate";
import { compareRank } from "@/lib/opportunities/store";
import { CONFIDENCE_MULTIPLIER } from "@/lib/opportunities/rec-types";
import { getSupabaseAdmin } from "@/lib/supabase/server";

async function main() {
  const [workspaceId, outDir, flag] = process.argv.slice(2);
  if (!workspaceId || !/^[0-9a-f-]{36}$/i.test(workspaceId) || !outDir) {
    console.error("usage: tsx scripts/preview-recs.ts <workspace-uuid> <out-dir> [--facts]");
    process.exit(2);
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const { data: brand } = await supabase
    .from("brand_profiles")
    .select("brand_name, website_url")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  const started = Date.now();
  const result = await refreshOpportunities(workspaceId, { persist: false });
  const facts =
    flag === "--facts" && brand?.website_url
      ? await ensureFacts(workspaceId, String(brand.website_url), { persist: false })
      : null;

  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  writeFileSync(join(outDir, `recs-preview-${stamp}.json`), JSON.stringify({ brand, result, facts }, null, 2));

  // Same order the customer sees: rank score, then in-house first.
  const visible = result.candidates
    .filter((c) => c.grounding.validation.passed)
    .map((c) => ({ ...c, rankScore: c.impact * CONFIDENCE_MULTIPLIER[c.confidence] }))
    .sort(compareRank);
  const held = result.candidates.filter((c) => !c.grounding.validation.passed);
  const pct = (m: { baseline: number | null; unit: string }) =>
    m.baseline === null ? "not measured" : m.unit === "percent" ? `${m.baseline}%` : String(m.baseline);
  const lines: string[] = [
    `# Recommendations preview: ${brand?.brand_name ?? workspaceId}`,
    "",
    `Generated ${new Date().toISOString()} in ${Math.round((Date.now() - started) / 1000)} s. Read-only: nothing was written.`,
    "",
    `Inventory: ${result.candidates[0]?.grounding.inventory.ok ? "ok" : "unavailable"}, ${result.candidates[0]?.grounding.inventory.urlCount ?? 0} URLs (${result.candidates[0]?.grounding.inventory.source ?? "n/a"}). Visible: ${visible.length}. Held: ${held.length}.`,
    "",
    ...(result.notes.length ? ["Notes: " + result.notes.join(" ")] : []),
    ...((result.adminNotes ?? []).length ? ["Admin notes: " + (result.adminNotes ?? []).join(" "), ""] : [""]),
    "## Visible recommendations (ranked)",
    "",
  ];
  visible.forEach((c, i) => {
    const g = c.grounding;
    lines.push(
      `### ${i + 1}. ${c.title}`,
      "",
      `- Type: ${REC_TYPES[c.recType].label} · impact ${c.impact} · ${c.confidence} confidence · ${CONTROL_LABEL_TEXT[g.control]}`,
      `- Mode: ${g.mode ?? "n/a"}${g.matchedUrls.length ? ` · page: ${g.matchedUrls.join(", ")}` : ""}${g.relatedUrls.length ? ` · related: ${g.relatedUrls.join(", ")}` : ""}`,
      `- What to do: ${c.recommendation}`,
      ...fixStepsFor(c.recType, c.gapType, g.mode, g.findings, { competitorSite: g.competitorSite }).map((s, j) => `  ${j + 1}. ${s}`),
      `- Measure: ${g.metric.name}, ${pct(g.metric)} today (${g.metric.sampleCount} answers)`,
      `- Review: checkpoint ${g.checkpointDays} days after shipping, fair evaluation after ${g.evaluateDays} days`,
      ...(g.findings.length ? [`- Page findings: ${g.findings.join(", ")}`] : []),
      ...(g.weakMatches.length ? [`- Weak matches (not used): ${g.weakMatches.join(", ")}`] : []),
      ""
    );
  });
  lines.push("## Held for review", "");
  if (held.length === 0) lines.push("None.", "");
  for (const c of held) {
    lines.push(`- ${c.title}: ${c.grounding.validation.failures.map((f) => FAILURE_TEXT[f]).join(" ")}`);
  }
  if (facts) {
    lines.push("", `## Product facts (${facts.facts.length}, ${facts.extracted} newly extracted${facts.note ? `, ${facts.note}` : ""})`, "");
    for (const f of facts.facts) lines.push(`- \`${f.key}\` (${f.category}): ${f.fact} · source ${f.sourceUrl} · "${f.sourceQuote}"`);
  }
  writeFileSync(join(outDir, `recs-preview-${stamp}.md`), lines.join("\n") + "\n");
  console.log(`visible=${visible.length} held=${held.length} -> ${outDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
