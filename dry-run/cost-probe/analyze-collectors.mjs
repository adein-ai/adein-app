// Granular comparison of every collection path in <dir>/answers.jsonl, across repeated runs:
// pricing, time, accuracy proxies, agreement with the API, and run-to-run repeatability.
// Usage: node analyze-collectors.mjs <dir>   -> <dir>/analysis.json + <dir>/analysis.md
// Accuracy has no answer key, so it is measured by checkable proxies, identical for every path.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(HERE, process.argv[2] || "2026-09-26-collector-vs-api");
const input = JSON.parse(readFileSync(path.join(DIR, "input.json"), "utf8"));
// An "answer" that is only the prompt echoed back (Oxylabs Perplexity does this when the site returns
// sources but no written answer) is a non-answer. Counting it would record the prompt's own brand
// names as mentions, so it is marked undelivered before anything is scored.
const promptText = new Map(input.prompts.map(p => [p.id, p.text]));
const bare = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const rows = readFileSync(path.join(DIR, "answers.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)).map(r => ({ rep: 1, ...r }))
  .map(r => (r.ok && bare(r.text) === bare(promptText.get(r.prompt_id)) ? { ...r, ok: false, error: "prompt echoed, no answer", cost: r.cost } : r));
const cell = new Map(); for (const r of rows) cell.set(`${r.engine}|${r.method}|${r.rep}|${r.prompt_id}`, r); // last write wins per run
const get = (e, m, rep, pid) => cell.get(`${e}|${m}|${rep}|${pid}`);
const repsOf = (e, m) => [...new Set(rows.filter(r => r.engine === e && r.method === m).map(r => r.rep))].sort((a, b) => a - b);

const METHOD_LABEL = { api: "API", collector: "Bright Data", oxylabs: "Oxylabs" };
const ENGINE_LABEL = { gemini: "Gemini", perplexity: "Perplexity" };
const ANALYSIS_PER_ANSWER = 0.00152;
const STD_ANSWERS_PER_MONTH = 30 * (365.25 / 12 / 7);
const CHATGPT_OXY_PER_ANSWER = 0.0015;

const LEXICON = {
  "Dot & Key": ["dot & key", "dot and key", "dotandkey"], "Minimalist": ["minimalist"], "Deconstruct": ["deconstruct"],
  "Plum": ["plum goodness", "plum"], "Mamaearth": ["mamaearth", "mama earth"], "The Derma Co": ["the derma co", "derma co"],
  "Aqualogica": ["aqualogica"], "Azah": ["azah"], "Foxtale": ["foxtale"], "Re'equil": ["re'equil", "reequil", "re equil"],
  "The Ordinary": ["the ordinary"], "CeraVe": ["cerave"], "Cetaphil": ["cetaphil"], "Neutrogena": ["neutrogena"],
  "La Roche-Posay": ["la roche-posay", "la roche posay"], "Pilgrim": ["pilgrim"], "Lakme": ["lakme", "lakmé"],
  "Garnier": ["garnier"], "Pond's": ["pond's", "ponds"], "Simple": ["simple kind to skin"], "Bioderma": ["bioderma"],
  "Himalaya": ["himalaya"], "Biotique": ["biotique"], "WOW": ["wow skin science"], "mCaffeine": ["mcaffeine"],
  "Conscious Chemist": ["conscious chemist"], "Fixderma": ["fixderma"], "Sebamed": ["sebamed"], "Olay": ["olay"],
  "Innisfree": ["innisfree"], "COSRX": ["cosrx"], "Beauty of Joseon": ["beauty of joseon"], "Hyphen": ["hyphen"],
  "Earth Rhythm": ["earth rhythm"], "Chemist at Play": ["chemist at play"], "Bare Anatomy": ["bare anatomy"],
  "Clinique": ["clinique"], "Kaya": ["kaya skin clinic", "kaya"], "Sugar": ["sugar cosmetics"], "Nivea": ["nivea"],
  "Lotus": ["lotus herbals"], "Brillare": ["brillare"], "Juicy Chemistry": ["juicy chemistry"], "Forest Essentials": ["forest essentials"],
  "Kama Ayurveda": ["kama ayurveda"], "Clean & Clear": ["clean & clear", "clean and clear"], "Paula's Choice": ["paula's choice", "paulas choice"],
};
const INDIA_CUES = ["₹", "rupee", " rs.", " rs ", "inr", "nykaa", "amazon.in", "amazon india", "flipkart", "purplle", "myntra", "tira", "1mg", "apollo pharmacy", "blinkit", "zepto", "swiggy instamart", "bigbasket"];

const norm = s => ` ${String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9₹']+/g, " ").replace(/\s+/g, " ")} `;
const brandsIn = text => { const t = norm(text); return new Set(Object.entries(LEXICON).filter(([, al]) => al.some(a => t.includes(norm(a)))).map(([n]) => n)); };
const isIndia = text => { const t = ` ${String(text ?? "").toLowerCase()} `; return INDIA_CUES.some(c => t.includes(c)); };
const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };
const domains = r => new Set((r?.citations ?? []).map(domain).filter(Boolean));
const jaccard = (a, b) => { if (!a.size && !b.size) return 1; const i = [...a].filter(x => b.has(x)).length; return i / (a.size + b.size - i); };
const pct = (n, d) => (d ? +(100 * n / d).toFixed(1) : null);
const avgPct = xs => (xs.length ? +(100 * xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null);
const quant = (xs, q) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))].toFixed(1); };
const mean = xs => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null);

const promptBrands = new Map(input.prompts.map(p => [p.id, brandsIn(p.text)]));
const namesDnK = new Set(input.prompts.filter(p => promptBrands.get(p.id).has("Dot & Key")).map(p => p.id));
const hasDnK = r => brandsIn(r.text).has("Dot & Key");

const paths = [];
for (const engine of ["gemini", "perplexity"]) for (const method of ["api", "collector", "oxylabs"]) {
  const reps = repsOf(engine, method);
  if (!reps.length) continue;
  const all = reps.flatMap(rep => input.prompts.map(p => get(engine, method, rep, p.id)).filter(Boolean));
  const ok = all.filter(r => r.ok);
  const cost = all.reduce((a, r) => a + (r.cost ?? 0), 0);
  const perAnswer = ok.length ? cost / ok.length : null;
  const perRep = reps.map(rep => {
    const rs = input.prompts.map(p => get(engine, method, rep, p.id)).filter(Boolean);
    const good = rs.filter(r => r.ok);
    const lastDone = good.map(r => r.since_start_s).filter(x => typeof x === "number");
    return { rep, delivered: good.length, of: input.prompts.length,
      timed_out: rs.filter(r => /timeout|stopped/.test(r.error ?? "")).length,
      batch_s: method === "collector" ? (rs[0]?.latency_s ?? null) : null,
      last_answer_s: lastDone.length ? +Math.max(...lastDone).toFixed(1) : null };
  });
  const lat = ok.map(r => r.latency_s).filter(x => typeof x === "number");
  const onQ = ok.filter(r => promptBrands.get(r.prompt_id).size > 0);
  const unprompted = ok.filter(r => !namesDnK.has(r.prompt_id));

  // Run-to-run repeatability: same path, same prompt, different runs.
  const rep = { prompts: 0, sameVerdict: 0, brandJ: [], domainJ: [] };
  for (const p of input.prompts) {
    const got = reps.map(r => get(engine, method, r, p.id)).filter(r => r?.ok);
    if (got.length < 2) continue;
    rep.prompts++;
    if (new Set(got.map(hasDnK)).size === 1) rep.sameVerdict++;
    for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
      rep.brandJ.push(jaccard(brandsIn(got[i].text), brandsIn(got[j].text)));
      rep.domainJ.push(jaccard(domains(got[i]), domains(got[j])));
    }
  }

  paths.push({
    engine, method, label: `${ENGINE_LABEL[engine]} · ${METHOD_LABEL[method]}`, runs: reps.length,
    delivery: { delivered: ok.length, attempted: reps.length * input.prompts.length, pct: pct(ok.length, reps.length * input.prompts.length), per_run: perRep },
    pricing: {
      spent_usd: +cost.toFixed(4), per_answer_usd: perAnswer === null ? null : +perAnswer.toFixed(5),
      per_1k_answers_usd: perAnswer === null ? null : +(perAnswer * 1000).toFixed(2),
      standard_month_per_brand_usd: perAnswer === null ? null : +(STD_ANSWERS_PER_MONTH * (perAnswer + ANALYSIS_PER_ANSWER)).toFixed(2),
    },
    time: method === "api"
      ? { basis: "per answer", mean_s: mean(lat), p50_s: quant(lat, 0.5), p90_s: quant(lat, 0.9), max_s: quant(lat, 1) }
      : method === "collector"
        ? { basis: "whole batch per run", per_run_s: perRep.map(r => (r.delivered ? r.batch_s : `timeout(${r.batch_s ?? "?"})`)) }
        : { basis: "per job from its submit; last = whole batch", p50_s: quant(lat, 0.5), p90_s: quant(lat, 0.9), max_s: quant(lat, 1),
            last_answer_per_run_s: perRep.map(r => r.last_answer_s) },
    accuracy: {
      on_question_pct: pct(onQ.filter(r => [...promptBrands.get(r.prompt_id)].every(b => brandsIn(r.text).has(b))).length, onQ.length), on_question_n: onQ.length,
      india_localised_pct: pct(ok.filter(r => isIndia(r.text)).length, ok.length),
      dnk_mention_all_pct: pct(ok.filter(hasDnK).length, ok.length),
      dnk_mention_unprompted_pct: pct(unprompted.filter(hasDnK).length, unprompted.length), unprompted_n: unprompted.length,
      avg_brands_named: mean(ok.map(r => brandsIn(r.text).size)),
      avg_answer_chars: ok.length ? Math.round(ok.reduce((a, r) => a + (r.text?.length ?? 0), 0) / ok.length) : null,
      with_citations_pct: pct(ok.filter(r => (r.citations?.length ?? 0) > 0).length, ok.length),
      avg_citations: mean(ok.map(r => r.citations?.length ?? 0)),
    },
    repeatability: rep.prompts ? { prompts_with_2plus_runs: rep.prompts, same_dnk_verdict_every_run_pct: pct(rep.sameVerdict, rep.prompts),
      brand_set_overlap_pct: avgPct(rep.brandJ), cited_domain_overlap_pct: avgPct(rep.domainJ) } : null,
  });
}

// Agreement with the API baseline (run 1), and between the two collectors (same run).
const agreement = [];
for (const engine of ["gemini", "perplexity"]) {
  for (const method of ["collector", "oxylabs"]) {
    let n = 0, same = 0; const jb = [], jd = [];
    for (const rep of repsOf(engine, method)) for (const p of input.prompts) {
      const a = get(engine, "api", 1, p.id), c = get(engine, method, rep, p.id);
      if (!a?.ok || !c?.ok) continue;
      n++; if (hasDnK(a) === hasDnK(c)) same++;
      jb.push(jaccard(brandsIn(a.text), brandsIn(c.text))); jd.push(jaccard(domains(a), domains(c)));
    }
    if (n) agreement.push({ engine, pair: `API vs ${METHOD_LABEL[method]}`, answer_pairs: n, same_dnk_verdict_pct: pct(same, n), brand_set_overlap_pct: avgPct(jb), cited_domain_overlap_pct: avgPct(jd) });
  }
  let n = 0, same = 0; const jb = [], jd = [];
  for (const rep of repsOf(engine, "collector").filter(r => repsOf(engine, "oxylabs").includes(r))) for (const p of input.prompts) {
    const b = get(engine, "collector", rep, p.id), o = get(engine, "oxylabs", rep, p.id);
    if (!b?.ok || !o?.ok) continue;
    n++; if (hasDnK(b) === hasDnK(o)) same++;
    jb.push(jaccard(brandsIn(b.text), brandsIn(o.text))); jd.push(jaccard(domains(b), domains(o)));
  }
  if (n) agreement.push({ engine, pair: "Bright Data vs Oxylabs", answer_pairs: n, same_dnk_verdict_pct: pct(same, n), brand_set_overlap_pct: avgPct(jb), cited_domain_overlap_pct: avgPct(jd) });
}

// Standard plan: 30 prompts, weekly, ChatGPT via Oxylabs; every Gemini x Perplexity path combination.
const chatgptMonth = STD_ANSWERS_PER_MONTH * (CHATGPT_OXY_PER_ANSWER + ANALYSIS_PER_ANSWER);
const combos = [];
for (const g of paths.filter(p => p.engine === "gemini" && p.pricing.standard_month_per_brand_usd !== null))
  for (const q of paths.filter(p => p.engine === "perplexity" && p.pricing.standard_month_per_brand_usd !== null)) {
    const month = chatgptMonth + g.pricing.standard_month_per_brand_usd + q.pricing.standard_month_per_brand_usd;
    const price = m => +((month + 0.30) / (0.971 - m)).toFixed(2);
    combos.push({ gemini: METHOD_LABEL[g.method], perplexity: METHOD_LABEL[q.method], month_usd: +month.toFixed(2),
      price_80_margin: price(0.8), price_90_margin: price(0.9), margin_at_29_pct: +(100 * (29 - 29 * 0.029 - 0.30 - month) / 29).toFixed(1),
      gemini_delivery_pct: g.delivery.pct, perplexity_delivery_pct: q.delivery.pct });
  }

const out = { generated_at: new Date().toISOString(), prompts: input.prompts.length, unprompted_prompts: input.prompts.length - namesDnK.size, paths, agreement, standard_plan: combos,
  total_spent_usd: +paths.reduce((a, p) => a + p.pricing.spent_usd, 0).toFixed(4) };
writeFileSync(path.join(DIR, "analysis.json"), JSON.stringify(out, null, 2));

const md = [];
const v = x => (x === null || x === undefined ? "n/a" : x);
md.push(`# Gemini and Perplexity: API vs Bright Data vs Oxylabs (${out.generated_at.slice(0, 10)})`, "",
  `${out.prompts} Dot & Key prompts, market IN; ${out.unprompted_prompts} do not name Dot & Key. API: 1 run. Collectors: up to 4 runs, 5-minute cap. Total spent: $${out.total_spent_usd}.`, "");
md.push("## Delivery", "", "| Path | Runs | Delivered | Per run (delivered/20, timeouts) |", "|---|---:|---:|---|");
for (const p of paths) md.push(`| ${p.label} | ${p.runs} | ${p.delivery.delivered}/${p.delivery.attempted} (${v(p.delivery.pct)}%) | ${p.delivery.per_run.map(r => `r${r.rep}: ${r.delivered}${r.timed_out ? `, ${r.timed_out} t/o` : ""}`).join("; ")} |`);
md.push("", "## Pricing", "", "| Path | Per answer | Per 1K | Standard month, this engine (per brand) |", "|---|---:|---:|---:|");
for (const p of paths) md.push(`| ${p.label} | $${v(p.pricing.per_answer_usd)} | $${v(p.pricing.per_1k_answers_usd)} | $${v(p.pricing.standard_month_per_brand_usd)} |`);
md.push("", "## Time (seconds)", "", "| Path | Basis | Numbers |", "|---|---|---|");
for (const p of paths) md.push(`| ${p.label} | ${p.time.basis} | ${Object.entries(p.time).filter(([k]) => k !== "basis").map(([k, x]) => `${k.replace(/_s$/, "")}: ${Array.isArray(x) ? x.map(v).join(", ") : v(x)}`).join("; ")} |`);
md.push("", "## Accuracy proxies (all delivered answers)", "", "| Path | On-question | India-localised | D&K all | D&K unprompted | Brands named | Chars | With citations |", "|---|---:|---:|---:|---:|---:|---:|---:|");
for (const p of paths) { const a = p.accuracy; md.push(`| ${p.label} | ${v(a.on_question_pct)}% (n=${a.on_question_n}) | ${v(a.india_localised_pct)}% | ${v(a.dnk_mention_all_pct)}% | ${v(a.dnk_mention_unprompted_pct)}% (n=${a.unprompted_n}) | ${v(a.avg_brands_named)} | ${v(a.avg_answer_chars)} | ${v(a.with_citations_pct)}% |`); }
md.push("", "## Repeatability (same path, same prompt, across runs)", "", "| Path | Prompts | Same D&K verdict every run | Brand-set overlap | Cited-domain overlap |", "|---|---:|---:|---:|---:|");
for (const p of paths.filter(p => p.repeatability)) { const r = p.repeatability; md.push(`| ${p.label} | ${r.prompts_with_2plus_runs} | ${v(r.same_dnk_verdict_every_run_pct)}% | ${v(r.brand_set_overlap_pct)}% | ${v(r.cited_domain_overlap_pct)}% |`); }
md.push("", "## Agreement between paths", "", "| Engine | Pair | Answer pairs | Same D&K verdict | Brand-set overlap | Cited-domain overlap |", "|---|---|---:|---:|---:|---:|");
for (const a of agreement) md.push(`| ${ENGINE_LABEL[a.engine]} | ${a.pair} | ${a.answer_pairs} | ${v(a.same_dnk_verdict_pct)}% | ${v(a.brand_set_overlap_pct)}% | ${v(a.cited_domain_overlap_pct)}% |`);
md.push("", "## Standard plan (30 prompts, weekly, ChatGPT via Oxylabs)", "", "| Gemini via | Perplexity via | Month per brand | 80% margin | 90% margin | Margin at $29 | Delivery G / P |", "|---|---|---:|---:|---:|---:|---|");
for (const c of combos) md.push(`| ${c.gemini} | ${c.perplexity} | $${c.month_usd} | $${c.price_80_margin} | $${c.price_90_margin} | ${c.margin_at_29_pct}% | ${v(c.gemini_delivery_pct)}% / ${v(c.perplexity_delivery_pct)}% |`);
writeFileSync(path.join(DIR, "analysis.md"), md.join("\n") + "\n");
console.log(md.join("\n"));
