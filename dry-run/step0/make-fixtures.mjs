// Copies pilot collector records into test fixtures with the full page HTML removed (never stored).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
for (const k of ["ai_mode", "copilot", "gemini", "perplexity"]) {
  const p = `dry-run/step0/collector-${k}.json`; if (!existsSync(p)) { console.log("missing", k); continue; }
  const j = JSON.parse(readFileSync(p, "utf8"));
  const records = (j.records || []).map(r => { const c = { ...r }; delete c.answer_html; delete c.response_raw; if (typeof c.answer_section_html === "string") c.answer_section_html = c.answer_section_html.slice(0, 20000); return c; });
  writeFileSync(`lib/visibility/v3/__fixtures__/collector/${k}.json`, JSON.stringify({ engine: k, dataset_id: j.dataset_id, snapshot_id: j.snapshot_id, tat_s: j.tat_s, captured: "2026-09-07", records }, null, 2));
  console.log(k, records.length, "records", Object.keys(records[0] || {}).length, "keys");
}
// ChatGPT fixture from the 2026-09-06 check (IN_upper variant)
const chk = JSON.parse(readFileSync("dry-run/cost-probe/2026-09-06-brightdata-check/bd-variants-results.json", "utf8"));
const variants = Object.entries(chk).map(([name, v]) => { const rec = Array.isArray(v) ? v[0] : (v.record || v.records?.[0] || v); const c = { ...rec }; delete c.answer_html; delete c.response_raw; delete c.response_raw_additional_prompt; return { variant: name, record: c }; }).filter(x => x.record && x.record.prompt);
writeFileSync("lib/visibility/v3/__fixtures__/collector/chatgpt.json", JSON.stringify({ engine: "chatgpt", dataset_id: "gd_m7aof0k82r803d5bjm", captured: "2026-09-06", records: variants.map(v => v.record), variants: variants.map(v => v.variant) }, null, 2));
console.log("chatgpt", variants.length, "variants", variants.map(v => v.variant).join(","));
