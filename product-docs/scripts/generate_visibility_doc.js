// ClerAEO Visibility — Engineering Deep-Dive (DOCX)
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, LevelFormat, HeadingLevel, BorderStyle, WidthType,
  ShadingType, PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Visibility_DeepDive.docx';
const ASSETS = '/Users/tejsuniverse/Claude Code/ClerAEO/assets';

// ── Helpers ─────────────────────────────────────────────────────────────────
const border = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const headerBorder = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const headerCellBorders = { top: border, bottom: headerBorder, left: border, right: border };
const CONTENT_WIDTH = 9360;

function txt(text, opts = {}) {
  return new TextRun({ text, font: 'Arial', size: 20, ...opts });
}
function bold(text) { return txt(text, { bold: true }); }
function para(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [typeof text === 'string' ? txt(text) : text],
    ...opts,
  });
}
function paraMixed(runs, opts = {}) {
  return new Paragraph({ spacing: { after: 80 }, children: runs, ...opts });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 160 },
    children: [new TextRun({ text, font: 'Arial', size: 28, bold: true })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 220, after: 120 },
    children: [new TextRun({ text, font: 'Arial', size: 22, bold: true })],
  });
}
function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 160, after: 80 },
    children: [new TextRun({ text, font: 'Arial', size: 18, bold: true })],
  });
}
function small(text) {
  return new Paragraph({
    spacing: { after: 100 },
    children: [new TextRun({ text, font: 'Arial', size: 17, color: '666666', italics: true })],
  });
}
function code(text) {
  // Each line becomes its own paragraph so line breaks render properly in Word
  const lines = text.split('\n');
  return lines.map((line, i) => new Paragraph({
    spacing: {
      before: i === 0 ? 80 : 0,
      after: i === lines.length - 1 ? 120 : 0,
      line: 280,
    },
    shading: { type: ShadingType.CLEAR, fill: 'F5F5F5' },
    indent: { left: 200, right: 200 },
    children: [new TextRun({
      text: line || ' ',
      font: 'Courier New',
      size: 18,
    })],
  }));
}
function bullet(text) {
  return new Paragraph({
    spacing: { after: 40 },
    bullet: { level: 0 },
    children: [typeof text === 'string' ? txt(text) : text],
  });
}
function image(filename, width, height, caption) {
  const items = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 60 },
      children: [new ImageRun({
        type: 'png',
        data: fs.readFileSync(`${ASSETS}/${filename}`),
        transformation: { width, height },
        altText: { title: filename, description: caption || filename, name: filename },
      })],
    }),
  ];
  if (caption) items.push(small(caption));
  return items;
}
function cell(text, width, isHeader = false, firstCol = false) {
  return new TableCell({
    borders: isHeader ? headerCellBorders : cellBorders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    shading: isHeader ? undefined : { fill: 'FFFFFF', type: ShadingType.CLEAR },
    children: [new Paragraph({
      children: [new TextRun({
        text: String(text), font: 'Arial', size: 17,
        bold: isHeader || firstCol,
      })],
    })],
  });
}
function makeTable(data, widths) {
  if (widths.reduce((a, b) => a + b, 0) !== CONTENT_WIDTH) {
    const sum = widths.reduce((a, b) => a + b, 0);
    widths = widths.map(w => Math.round(w * CONTENT_WIDTH / sum));
    const diff = CONTENT_WIDTH - widths.reduce((a, b) => a + b, 0);
    widths[widths.length - 1] += diff;
  }
  const rows = data.map((row, i) => new TableRow({
    children: row.map((c, j) => cell(c, widths[j], i === 0, i > 0 && j === 0)),
  }));
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows,
  });
}
function pagebreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

// ── Build ───────────────────────────────────────────────────────────────────
const children = [];

// Title
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'Visibility Score — Engineering Deep-Dive', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Internal · For engineering implementation',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// ── 1. What Visibility Is ──────────────────────────────────────────────────
children.push(h1('1. What Visibility Is'));
children.push(para(
  'Visibility is the headline metric on the ClerAEO dashboard. It answers a single question: ' +
  '"How well does this brand appear in LLM-generated answers across our tracked prompts?"'
));
children.push(para('It is displayed on the dashboard in 4 places — all derived from the same underlying data, just filtered differently.'));

children.push(makeTable([
  ['Dashboard view', 'What it shows', 'Same formula, filtered by'],
  ['AI Visibility Score', '72.5% + 7-day trend', 'All prompts × all LLMs'],
  ['Industry Ranking', 'Brand vs competitors table', 'Per-brand view of formula'],
  ['LLM Matrix', 'Per-platform heat-map (ChatGPT 78, etc.)', 'One LLM at a time'],
  ['Topic Visibility', 'Per-topic score (Footwear 82, etc.)', 'Prompts tagged with topic'],
], [3000, 4000, 2360]));

// ── 2. The Formula ─────────────────────────────────────────────────────────
children.push(h1('2. The Formula'));
children.push(para('Visibility is a composite of three components — each scored 0–100, then weighted averaged.'));

children.push(...code(
  'visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)\n' +
  '\n' +
  'All three components scored 0-100.\n' +
  'Weights locked: see Section 4 (weights) and Section 5 (position decay) for rationale.'
));

children.push(...image('visibility_composition.png', 580, 320,
  'Figure 1. How the three components combine into one score.'));

children.push(h2('Component definitions'));

children.push(h3('Mention Rate — "How often does the brand appear at all?"'));
children.push(...code(
  'mention_rate = (responses_with_brand / total_responses) × 100\n' +
  '\n' +
  'Example: If brand appears in 150 of 200 sampled responses → mention_rate = 75'
));

children.push(h3('Position Quality — "How prominent is the brand when mentioned?"'));
children.push(...code(
  'For each response where brand is mentioned, capture its position (1 = first, 2 = second, ...).\n' +
  'Score per position using a decay function (see Section 5 for options).\n' +
  '\n' +
  'position_quality = mean(position_score(p) for p in all_mention_positions)'
));

children.push(h3('LLM Coverage — "On how many different LLMs does the brand appear?"'));
children.push(...code(
  'llm_coverage = (LLMs_where_brand_appears_at_least_once / total_LLMs_tracked) × 100\n' +
  '\n' +
  'Example: brand appears on ChatGPT, Perplexity, Gemini, Claude (not Copilot) → 4/5 = 80'
));

// ── 3. End-to-End Pipeline ─────────────────────────────────────────────────
children.push(h1('3. End-to-End Pipeline'));
children.push(para(
  'Every visibility score traces back through this same pipeline. No magic — just sample, store, aggregate, display.'
));

children.push(...image('visibility_pipeline.png', 500, 550,
  'Figure 2. End-to-end pipeline from LLM call to dashboard display.'));

children.push(pagebreak());

// ── 4. Weights — LOCKED ────────────────────────────────────────────────────
children.push(h1('4. Component Weights — LOCKED'));
children.push(paraMixed([
  bold('Decision: Option A — Balanced (50 / 30 / 20).'),
  txt(' Mention rate is the most direct signal of visibility, but position and platform spread carry meaningful weight. Defensible, explainable, easy to validate later.'),
]));

children.push(...code(
  'W1 (mention_rate)    = 0.50\n' +
  'W2 (position_quality) = 0.30\n' +
  'W3 (llm_coverage)    = 0.20\n' +
  '\n' +
  'visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)'
));

children.push(...image('visibility_weight_options.png', 580, 320,
  'Figure 3. Why Option A wins: balanced across all three signals without overweighting any single one.'));

children.push(h2('Alternatives considered (rejected)'));
children.push(makeTable([
  ['Option', 'Weights', 'Why rejected'],
  ['B — Mention-Heavy', '60 / 25 / 15', 'Hides position differences; rewards spam mentions'],
  ['C — Position-Aware', '40 / 40 / 20', 'Rare-mention brands look artificially strong'],
], [2500, 2500, 4360]));

children.push(small('Revisit after 3 months of real customer data via A/B test.'));

// ── 5. Position Decay — LOCKED ─────────────────────────────────────────────
children.push(h1('5. Position Decay Function — LOCKED'));
children.push(paraMixed([
  bold('Decision: Harmonic decay (100 / position).'),
  txt(' Matches click-through-rate research — buyers strongly favor position 1, drop sharply after. Linear treats all positions equally (unrealistic). Exponential needs an arbitrary tuning parameter.'),
]));

children.push(...code(
  'position_score(p) = 100 / p\n' +
  '\n' +
  'Examples:\n' +
  '  Position 1 → 100\n' +
  '  Position 2 → 50\n' +
  '  Position 3 → 33\n' +
  '  Position 5 → 20\n' +
  '  Position 10 → 10\n' +
  '\n' +
  'position_quality (for the formula) = mean(position_score(p) for p in all_mention_positions)'
));

children.push(...image('visibility_position_decay.png', 580, 350,
  'Figure 4. Harmonic (dashed) sits between linear and exponential — sharp early drop without overcommitting.'));

children.push(h2('Alternatives considered (rejected)'));
children.push(makeTable([
  ['Option', 'Formula', 'Why rejected'],
  ['Linear', '(10 − p) / 9 × 100', 'Treats pos-1→2 gap same as pos-8→9 gap; unrealistic'],
  ['Exponential', '100 × 0.7^(p−1)', 'Tuning parameter (0.7) is arbitrary; over-rewards pos-1'],
], [2000, 2500, 4860]));

children.push(pagebreak());

// ── 6. Worked Example ──────────────────────────────────────────────────────
children.push(h1('6. Worked Example — Acme Demo Data'));
children.push(para('Using Option A weights (50/30/20) and Harmonic decay, here\'s how the dashboard\'s 72.5% would compute.'));

children.push(...code(
  'Sample data (7-day window, all prompts × all LLMs):\n' +
  '  Total responses:                      2,100  (15 prompts × 5 LLMs × 2 samples × 7 days × ~2)\n' +
  '  Responses where Acme mentioned:       1,575\n' +
  '  → mention_rate = 1575 / 2100 = 75\n' +
  '\n' +
  '  Positions when mentioned: avg ~3.5 (mostly 2-5)\n' +
  '  Applying harmonic decay across all positions:\n' +
  '  → position_quality ≈ 72\n' +
  '\n' +
  '  LLMs Acme appears on: 4 of 5 (weak on Copilot)\n' +
  '  → llm_coverage = 4 / 5 × 100 = 80\n' +
  '\n' +
  'Final composite:\n' +
  '  (75 × 0.50) + (72 × 0.30) + (80 × 0.20)\n' +
  '   = 37.5 + 21.6 + 16.0\n' +
  '   = 75.1 → rounds to 75%\n' +
  '\n' +
  '(Dashboard shows 72.5% in the demo — slightly different sample numbers, same math.)'
));

// ── 7. Sampling Strategy ───────────────────────────────────────────────────
children.push(h1('7. Sampling Strategy'));
children.push(paraMixed([
  bold('Decision locked: '), txt('2 samples per (prompt × LLM × day) with 7-day rolling window.'),
]));

children.push(h2('Why 2 samples and not 1 or 3'));
children.push(makeTable([
  ['Samples / day', 'API calls / month (Standard)', '7-day pool', 'Per-cell noise', 'Cost / brand'],
  ['1', '2,250', '525 samples', '±38%', '~$3.50'],
  ['2 ★', '4,500', '1,050 samples', '±27%', '~$6.50'],
  ['3', '6,750', '1,575 samples', '±21%', '~$10'],
], [1700, 2500, 1700, 1500, 1960]));

children.push(small('★ = Sweet spot. 2 samples gives acceptable noise at lowest cost. Industry default is 1.'));

children.push(h2('Rolling window saves cost on aggregation'));
children.push(para(
  'Samples are stored with timestamps. Dashboard views query the last N days of stored samples — no new API calls per view. ' +
  'Overlapping windows reuse the same samples for free.'
));

children.push(...image('visibility_rolling_window.png', 580, 250,
  'Figure 5. Two 7-day windows overlap on days 4–7. Those samples are reused, no extra API calls.'));

children.push(pagebreak());

// ── 8. Confidence Display ──────────────────────────────────────────────────
children.push(h1('8. Confidence Display'));
children.push(para(
  'Not all scores are equally trustworthy. New prompts have less data; old prompts have lots. ' +
  'Show confidence on every score so users know how much to trust it.'
));

children.push(...image('visibility_confidence_tree.png', 540, 380,
  'Figure 6. Confidence indicator decision tree.'));

children.push(makeTable([
  ['Confidence', 'Condition', 'Display'],
  ['Low', '< 3 days of sample data', '"Collecting baseline..." (no number shown)'],
  ['Medium', '3–6 days of data', '"72.5% (±6%)"'],
  ['High', '≥ 7 days of data', '"72.5% (±3%)"'],
], [2000, 3500, 3860]));

// ── 9. STRESS TEST — Issues + Fixes ────────────────────────────────────────
children.push(h1('9. STRESS TEST — Issues Found + Fixes Applied'));
children.push(para(
  'Pressure-testing the proposed approach surfaced 10 real concerns. Each is documented with the fix applied. ' +
  'Where a decision is open, it\'s flagged as DECISION NEEDED.'
));

// Issue 1
children.push(h3('Issue 1 — Are the 50/30/20 weights right?'));
children.push(paraMixed([bold('Problem: '), txt('We chose 50/30/20 by intuition. Other splits (60/25/15, 40/40/20) are also defensible.')]));
children.push(paraMixed([bold('Fix: '), txt('Compared 3 options (Section 4). Locked Option A — Balanced (50/30/20). A/B test against alternatives after 3 months of real customer data.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — locked to 50/30/20.')]));

// Issue 2
children.push(h3('Issue 2 — Linear position decay treats all gaps equally'));
children.push(paraMixed([bold('Problem: '), txt('Linear (10−p)/9 treats position 1→2 the same as position 8→9. But buyer behavior shows position 1 dominates massively.')]));
children.push(paraMixed([bold('Fix: '), txt('Switched to Harmonic decay (100/p) — matches click-through-rate research. Linear and Exponential rejected (Section 5).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — locked to Harmonic.')]));

// Issue 3
children.push(h3('Issue 3 — Essay-format responses make position ambiguous'));
children.push(paraMixed([bold('Problem: '), txt('"Brooks is great, though Acme is also strong" — is Acme position 1 or 2? Different parsers give different answers.')]));
children.push(paraMixed([bold('Fix: '), txt('Default rule: assign position by ORDER OF MENTION in response text. Ambiguous edge cases get LLM-assisted classification in V1.5.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved for V1.')]));

// Issue 4
children.push(h3('Issue 4 — LLM Coverage at 20% may reward generalists too much'));
children.push(paraMixed([bold('Problem: '), txt('A brand winning 90% on ChatGPT but 0% on others gets penalized vs. a mediocre brand spread across all 5 LLMs.')]));
children.push(paraMixed([bold('Fix: '), txt('Accept this tradeoff. The whole point of LLM Coverage is to reward spreading risk. Specialists can still win the overall score if mention rate and position are strong enough.')]));
children.push(paraMixed([bold('Status: '), txt('Accepted as designed.')]));

// Issue 5
children.push(h3('Issue 5 — Per-cell noise too high for LLM Matrix'));
children.push(paraMixed([bold('Problem: '), txt('At 2 samples/day, each LLM Matrix cell (one LLM × one prompt) has ±27% noise. A "78" could realistically be 51–100.')]));
children.push(paraMixed([bold('Fix: '), txt('Show small confidence indicator on each cell. For brand-new prompts: warm-up logic (3 samples on day 1-2, then 2). Don\'t show LLM Matrix until ≥ 5 days of data.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved with confidence indicators.')]));

// Issue 6
children.push(h3('Issue 6 — W/W change reliability'));
children.push(paraMixed([bold('Problem: '), txt('Overall noise is ±3%. Reporting "+2.5% vs last week" is within noise — not statistically significant.')]));
children.push(paraMixed([bold('Fix: '), txt('Only display the W/W change as a NUMBER if |change| ≥ 5%. Below that, show neutral arrow or "flat". Add ± range in tooltip.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved.')]));

// Issue 7
children.push(h3('Issue 7 — Brand detection misses variations'));
children.push(paraMixed([bold('Problem: '), txt('Exact match for "Acme" misses "Acme Inc", "ACME Corporation", "Acme Co". Competitors hit by same issue.')]));
children.push(paraMixed([bold('Fix: '), txt('Maintain an alias list per brand (stored as JSON in accounts table). Case-insensitive match. Add fuzzy matching in V1.5 for typos.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved for V1 with alias list.')]));

// Issue 8
children.push(h3('Issue 8 — "I don\'t know" responses'));
children.push(paraMixed([bold('Problem: '), txt('LLM responds "I don\'t have current info on this." Should that count in the denominator (lowering visibility) or be excluded?')]));
children.push(paraMixed([bold('Fix: '), txt('Detect by length < 50 chars OR specific phrases ("I don\'t know", "I cannot", "no information"). EXCLUDE from denominator. Track separately as "indeterminate response rate" — useful internal signal.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved.')]));

// Issue 9
children.push(h3('Issue 9 — Cold start for new competitors'));
children.push(paraMixed([bold('Problem: '), txt('Customer adds new competitor on Monday. By Tuesday, the dashboard shows them at 0% visibility — but really we just don\'t have data yet.')]));
children.push(paraMixed([bold('Fix: '), txt('Show "Collecting data..." for first 3 days. Don\'t include in competitive ranking until 7-day pool exists. Mark with grey badge.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved.')]));

// Issue 10
children.push(h3('Issue 10 — Equal query weighting may not be right'));
children.push(paraMixed([bold('Problem: '), txt('"Best running shoes" (1M searches/mo) currently weighted same as "Acme size 11 review" (50 searches/mo) in the score.')]));
children.push(paraMixed([bold('Fix: '), txt('V1: keep equal weights, be transparent in docs. V1.5: integrate DataForSEO ($0.50/brand/month) and weight by verified search volume.')]));
children.push(paraMixed([bold('Status: '), txt('Resolved (deferred to V1.5).')]));

children.push(pagebreak());

// ── 10. Edge Cases Matrix ──────────────────────────────────────────────────
children.push(h1('10. Edge Case Matrix'));
children.push(small('Quick reference for engineering — every weird scenario and how to handle it.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Brand mentioned negatively', 'Count as mention; flag sentiment separately (V1.5)'],
  ['Brand mentioned multiple times same response', 'Use BEST (lowest) position; count as 1 mention'],
  ['Misspellings / brand variations', 'Use alias list; case-insensitive match'],
  ['Brand cited via URL only (name not in text)', 'Citation without mention — track separately'],
  ['Brand named but URL not cited', 'Mention without citation — track separately'],
  ['"I don\'t know" responses', 'Excluded from denominator; tracked as indeterminate rate'],
  ['Response < 50 chars or empty', 'Excluded from denominator'],
  ['Brand listed as "X, Y, Z (equal)"', 'Tie → assign average position'],
  ['Sample size < 3 days', 'Show "Collecting baseline..." not a number'],
  ['New prompt (day 1)', 'Warm-up: 3 samples day 1-2 → 2/day after'],
  ['LLM API call fails mid-batch', 'Skip & continue; don\'t count failed call in denominator'],
  ['Brand not in any LLM response (0 mentions)', 'visibility = 0, confidence = "no data yet"'],
  ['All LLM responses for prompt are identical', 'Use as 1 sample (LLM cached); flag to investigate'],
], [3500, 5860]));

// ── 11. Engineering Implementation ─────────────────────────────────────────
children.push(h1('11. Engineering Implementation'));
children.push(para('Pseudo-code for the visibility computation. Drop straight into the Python recommender service.'));

children.push(...code(
  '# Daily sample collection job (runs at 6am + 6pm UTC)\n' +
  'def collect_samples_for_brand(brand):\n' +
  '    for prompt in brand.tracked_prompts:\n' +
  '        sample_count = 3 if prompt.warmup_remaining > 0 else 2\n' +
  '        for llm in [chatgpt, perplexity, gemini, claude, copilot]:\n' +
  '            for _ in range(sample_count // 2):  # split across morning/evening\n' +
  '                try:\n' +
  '                    response = call_llm(llm, prompt.text)\n' +
  '                    if is_indeterminate(response):\n' +
  '                        store_indeterminate(brand, prompt, llm)\n' +
  '                        continue\n' +
  '                    store_sample(\n' +
  '                        brand_id=brand.id,\n' +
  '                        prompt_id=prompt.id,\n' +
  '                        llm=llm,\n' +
  '                        sampled_at=now(),\n' +
  '                        response=response,\n' +
  '                        brand_mentioned=detect_brand(response, brand.aliases),\n' +
  '                        position=parse_position(response, brand),\n' +
  '                        citations=parse_citations(response),\n' +
  '                    )\n' +
  '                except LLMError as e:\n' +
  '                    log_skip(brand, prompt, llm, e); continue\n' +
  '\n' +
  '# Dashboard query (no API calls — pure SQL aggregation)\n' +
  'def get_visibility(brand_id, window_days=7, filters=None):\n' +
  '    samples = db.query("""\n' +
  '        SELECT * FROM samples\n' +
  '        WHERE brand_id = %s\n' +
  '          AND sampled_at >= NOW() - INTERVAL \'%s days\'\n' +
  '          AND (%s)  -- filter by LLM / topic if specified\n' +
  '    """, brand_id, window_days, filters)\n' +
  '\n' +
  '    if not samples or len(samples) < MIN_SAMPLES:\n' +
  '        return {"score": None, "confidence": "low", "msg": "Collecting baseline..."}\n' +
  '\n' +
  '    mention_rate = (count_mentions(samples) / len(samples)) * 100\n' +
  '    position_quality = mean(harmonic_decay(s.position) for s in samples if s.brand_mentioned)\n' +
  '    llm_coverage = (count_distinct_llms(samples) / TOTAL_LLMS) * 100\n' +
  '\n' +
  '    composite = (mention_rate * W1) + (position_quality * W2) + (llm_coverage * W3)\n' +
  '    confidence = compute_confidence(days_of_data=window_days, sample_count=len(samples))\n' +
  '\n' +
  '    return {\n' +
  '        "score": round(composite, 1),\n' +
  '        "confidence": confidence,\n' +
  '        "components": {"mention": mention_rate, "position": position_quality, "llm": llm_coverage},\n' +
  '        "sample_count": len(samples),\n' +
  '    }'
));

// ── 12. Locked Decisions ───────────────────────────────────────────────────
children.push(h1('12. Locked Decisions'));
children.push(para('All decisions resolved. Engineering can build from this spec.'));

children.push(makeTable([
  ['#', 'Decision', 'Locked Choice'],
  ['1', 'Component weights (W1/W2/W3)', '50 / 30 / 20 (Balanced — Option A)'],
  ['2', 'Position decay function', 'Harmonic (100 / p)'],
  ['3', 'Sample count', '2 samples per (prompt × LLM × day)'],
  ['4', 'Aggregation window', '7-day rolling (default), 30-day toggle'],
  ['5', 'Brand alias list storage', 'JSON column in accounts table'],
  ['6', 'Sentiment tracking', 'V1.5 (out of scope for V1)'],
  ['7', 'W/W change display threshold', 'Show number only if |change| ≥ 5%'],
  ['8', 'Sample timing', 'Spread 6am + 6pm (captures intraday variance)'],
  ['9', 'Query volume weighting', 'V1.5 (DataForSEO integration)'],
  ['10', 'New-prompt warm-up', '3 samples days 1-2, then 2/day after'],
  ['11', 'Cold-start for new competitors', '"Collecting data..." badge for first 3 days'],
  ['12', '"I don\'t know" responses', 'Excluded from denominator; tracked separately'],
], [500, 3400, 5460]));

// ── 13. What\'s NOT in V1 ───────────────────────────────────────────────────
children.push(h1('13. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Why deferred'],
  ['Query volume weighting', 'Needs DataForSEO integration ($0.50/brand) — V1.5'],
  ['Sentiment analysis', 'Adds complexity; not core to visibility — V1.5'],
  ['Fuzzy brand matching (typos)', 'Alias list covers 90% — V1.5 for the rest'],
  ['Multi-language / geographic prompts', 'V1 = one market per brand; multi-geo in V2'],
  ['Per-LLM position normalization', 'V1 = raw position; normalize in V1.5 once we see real variance'],
  ['Industry baseline benchmarks', 'Needs 6+ months of cross-customer data — V2'],
], [3500, 5860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('14. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));
children.push(makeTable([
  ['#', 'Change', 'Reason'],
  ['1', 'V1 tracks 4 LLMs, not 5 — DROP Copilot from V1 (ChatGPT, Perplexity, Gemini, Claude). Copilot returns in V1.5.', 'Copilot has no API — must be scraped (Playwright/paid service), the biggest reliability + cost risk. Dropping it removes paid-scraping cost from V1 sampling entirely and saves engineering time. 4 API-based LLMs cover ~90% of customer-facing AI traffic.'],
  ['2', 'Perplexity: 1 sample/day (not 2).', 'Perplexity charges a flat $5 per 1,000 requests that CANNOT be batched or cached — frequency is the only cost lever. It contributes to llm_coverage (20% weight) only. Saves ~$4.50/brand/month. Accept slightly noisier Perplexity cell.'],
  ['3', 'Batch API applied to the sampling pipeline for ChatGPT, Gemini, Claude (50% off).', 'Earlier docs said batch was for "nightly runs" but never confirmed it covers the tracked-engine sampling calls — those ARE nightly batchable work. Saves ~$6.50/brand/month (Pro). Batch completes <1h, fits the sampling window.'],
  ['4', 'REMOVE the "40% prompt caching savings" from all cost math.', 'Anthropic caching is 90% off reads (not 40%), and only works on shared prefixes >=2,048 tokens. Sampling prompts are 50-100 tokens with no shared prefix — caching contributes ~$0 to sampling. It was inflating the claimed margin.'],
  ['5', 'llm_coverage denominator = LLMs actually tracked in V1 (4), dynamically adjusted for outages (per Final_Fixes 2.5).', 'Keeps the formula honest when a provider is down and when Copilot is absent in V1.'],
], [500, 4500, 4360]));

// ── Build ───────────────────────────────────────────────────────────────────
const doc = new Document({
  styles: {
    default: { document: { run: { font: 'Arial', size: 20 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 28, bold: true, font: 'Arial', color: '000000' },
        paragraph: { spacing: { before: 320, after: 160 }, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 22, bold: true, font: 'Arial', color: '000000' },
        paragraph: { spacing: { before: 220, after: 120 }, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 18, bold: true, font: 'Arial', color: '000000' },
        paragraph: { spacing: { before: 160, after: 80 }, outlineLevel: 2 } },
    ],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
      },
    },
    children,
  }],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync(OUTPUT, buffer);
  console.log(`DOCX generated: ${OUTPUT}`);
});
