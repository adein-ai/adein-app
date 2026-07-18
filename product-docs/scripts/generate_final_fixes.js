// Final Fixes and Optimization — fixes + cost only, no scope cuts
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType, PageBreak,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Final_Fixes_and_Optimization.docx';

const border = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const headerBorder = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const headerCellBorders = { top: border, bottom: headerBorder, left: border, right: border };
const CONTENT_WIDTH = 9360;

function txt(text, opts = {}) { return new TextRun({ text, font: 'Arial', size: 20, ...opts }); }
function bold(text) { return txt(text, { bold: true }); }
function para(text, opts = {}) {
  return new Paragraph({ spacing: { after: 80 }, children: [typeof text === 'string' ? txt(text) : text], ...opts });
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
  const lines = text.split('\n');
  return lines.map((line, i) => new Paragraph({
    spacing: {
      before: i === 0 ? 80 : 0,
      after: i === lines.length - 1 ? 120 : 0,
      line: 280,
    },
    shading: { type: ShadingType.CLEAR, fill: 'F5F5F5' },
    indent: { left: 200, right: 200 },
    children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 18 })],
  }));
}
function cell(text, width, isHeader = false, firstCol = false) {
  return new TableCell({
    borders: isHeader ? headerCellBorders : cellBorders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    shading: isHeader ? undefined : { fill: 'FFFFFF', type: ShadingType.CLEAR },
    children: [new Paragraph({
      children: [new TextRun({ text: String(text), font: 'Arial', size: 17, bold: isHeader || firstCol })],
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
  return new Table({ width: { size: CONTENT_WIDTH, type: WidthType.DXA }, columnWidths: widths, rows });
}
function pagebreak() { return new Paragraph({ children: [new PageBreak()] }); }

const children = [];

// ═══ TITLE ═══
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'ClerAEO — Final Fixes and Optimization', font: 'Arial', size: 40, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 240 },
  children: [new TextRun({
    text: 'Bug fixes and cost optimizations to apply on top of the existing feature deep-dive docs. Feature scope is UNCHANGED. This doc is additive only.',
    font: 'Arial', size: 18, color: '333333',
  })],
}));

// ═══ 1. HOW TO USE THIS DOC ═══
children.push(h1('1. How to Use This Doc'));
children.push(makeTable([
  ['Doc', 'Purpose', 'Status'],
  ['Visibility_DeepDive.docx', 'Feature spec — visibility scoring', 'Source of truth for feature'],
  ['Metrics_DeepDive.docx', 'Feature spec — mention/position/W/W', 'Source of truth for feature'],
  ['MatrixTopic_DeepDive.docx', 'Feature spec — LLM matrix + topic', 'Source of truth for feature'],
  ['DECISION_LOG.md', 'All locked decisions across features', 'Source of truth for decisions'],
  ['This doc', 'Bug fixes + cost optimizations to apply', 'Additive to the above'],
], [3200, 4200, 1960]));

children.push(para(
  'This doc does NOT cut features, change pricing, or defer scope. It flags specific technical bugs in ' +
  'the existing pseudocode + specific cost optimizations to layer on top.'
));

// ═══ 2. CRITICAL BUG FIXES ═══
children.push(h1('2. Critical Bug Fixes'));
children.push(small('Bugs found in pseudocode across the 3 deep-dive docs. Fix before coding starts.'));

children.push(h2('2.1 SQL injection risk — INTERVAL parameterization'));
children.push(paraMixed([
  bold('Bug: '),
  txt('All 3 docs use INTERVAL \'%s days\' — cannot be parameterized in psycopg2/asyncpg. Also raw filter fragments passed as bind parameters. Under deadline pressure engineer converts to f-string → SQL injection.'),
]));
children.push(...code(
  '# NEVER USE:\n' +
  'INTERVAL \'%s days\'                # not parameterizable\n' +
  'WHERE ... AND (%s)                # raw filter fragment = injection\n' +
  '\n' +
  '# ALWAYS USE:\n' +
  'sampled_at >= NOW() - make_interval(days => %s)\n' +
  'AND (%(llm)s IS NULL OR llm = %(llm)s)\n' +
  'AND (%(topic_id)s IS NULL OR prompt_id IN\n' +
  '    (SELECT id FROM prompts WHERE topic_id = %(topic_id)s AND account_id = %(account_id)s))'
));

children.push(h2('2.2 account_id isolation missing (violates locked P18)'));
children.push(paraMixed([
  bold('Bug: '),
  txt('P18 locks "account_id + brand_id on every new table, enforced at row level." But visibility.md compute_visibility takes only brand_id, store_sample writes no account_id, get_samples_for_topic takes no account_id. Two accounts tracking the same competitor brand = cross-tenant leakage.'),
]));
children.push(...code(
  '# WRONG (current spec):\n' +
  'def get_visibility(brand_id, window_days=7):\n' +
  '    samples = db.query("... WHERE brand_id = %s", brand_id)\n' +
  '\n' +
  '# RIGHT (fix):\n' +
  'def get_visibility(account_id, brand_id, window_days=7, as_of=None):\n' +
  '    as_of = as_of or datetime.utcnow()\n' +
  '    samples = db.query("""\n' +
  '        SELECT * FROM samples\n' +
  '        WHERE account_id = %s AND brand_id = %s\n' +
  '        AND sampled_at >= %s - make_interval(days => %s)\n' +
  '    """, account_id, brand_id, as_of, window_days)\n' +
  '\n' +
  '# Postgres RLS backstop:\n' +
  'CREATE POLICY samples_account_isolation ON samples\n' +
  '    USING (account_id = current_setting(\'app.current_account\')::uuid);'
));

children.push(h2('2.3 Sampling job not idempotent'));
children.push(paraMixed([
  bold('Bug: '),
  txt('collect_samples_for_brand loop has no job identity. BullMQ retry after worker crash re-samples already-completed prompts, silently inflating denominator and corrupting scores.'),
]));
children.push(...code(
  '# Add unique constraint on samples:\n' +
  'ALTER TABLE samples ADD COLUMN run_slot TEXT NOT NULL;\n' +
  '-- run_slot = "2026-07-04:am" or "2026-07-04:pm"\n' +
  'ALTER TABLE samples ADD COLUMN sample_idx INT NOT NULL DEFAULT 0;\n' +
  '\n' +
  'CREATE UNIQUE INDEX samples_dedup ON samples\n' +
  '  (account_id, brand_id, prompt_id, llm, run_slot, sample_idx);\n' +
  '\n' +
  '# BullMQ deterministic jobId:\n' +
  'jobId = f"{account_id}:{brand_id}:{date}:{slot}"\n' +
  '\n' +
  '# Insert with ON CONFLICT:\n' +
  'INSERT INTO samples (...) VALUES (...)\n' +
  'ON CONFLICT (account_id, brand_id, prompt_id, llm, run_slot, sample_idx)\n' +
  'DO NOTHING'
));

children.push(h2('2.4 compute_visibility crashes on zero mentions'));
children.push(paraMixed([
  bold('Bug: '),
  txt('mean(harmonic_decay(s.position) for s in samples if s.brand_mentioned) throws StatisticsError on empty sequence. Edge case matrix says visibility should be 0, code throws instead. Also no guard for s.position IS NULL.'),
]));
children.push(...code(
  'def compute_visibility(samples) -> Optional[float]:\n' +
  '    """Returns 0-100 float or None if no samples at all."""\n' +
  '    if not samples:\n' +
  '        return None\n' +
  '\n' +
  '    total = len(samples)\n' +
  '    mentioned = [s for s in samples if s.brand_mentioned]\n' +
  '    mention_rate = (len(mentioned) / total) * 100\n' +
  '\n' +
  '    # FIX: guard empty sequence + None positions\n' +
  '    valid_positions = [s.position for s in mentioned if s.position is not None]\n' +
  '    position_quality = (\n' +
  '        mean(100.0 / p for p in valid_positions)\n' +
  '        if valid_positions else 0\n' +
  '    )\n' +
  '\n' +
  '    llm_coverage = compute_llm_coverage(samples)  # see 2.5\n' +
  '\n' +
  '    return round(\n' +
  '        (mention_rate * 0.50) + (position_quality * 0.30) + (llm_coverage * 0.20),\n' +
  '        1\n' +
  '    )'
));

children.push(h2('2.5 llm_coverage denominator fixed at 5 (breaks on outages)'));
children.push(paraMixed([
  bold('Bug: '),
  txt('llm_coverage = LLMs_appeared / 5. If Copilot API is degraded 6 days, brand mechanically loses up to 4 visibility points through no fault of their own. Next week Copilot recovers → fake +6% ↑ that the customer credits to their content changes.'),
]));
children.push(...code(
  '# Dynamic denominator based on which LLMs had successful runs:\n' +
  'def compute_llm_coverage(samples):\n' +
  '    successful_llms = {s.llm for s in samples}\n' +
  '    active_llms = get_active_llms_in_window(samples.window)  # excludes outages\n' +
  '    if not active_llms:\n' +
  '        return 0\n' +
  '    return (len(successful_llms) / len(active_llms)) * 100'
));

children.push(h2('2.6 LLM Matrix per-cell formula degenerate'));
children.push(paraMixed([
  bold('Bug: '),
  txt('Applying the full visibility formula (50/30/20) to samples filtered to ONE LLM gives llm_coverage = 1/5 × 100 = 20 constant. That\'s 4 dead points in every cell (max cell = 84). The worked example shows 78 which isn\'t reachable under real conditions.'),
]));
children.push(...code(
  '# WRONG (current spec):\n' +
  'cell_score = compute_visibility(filtered_samples)  # gives 4-point dead weight\n' +
  '\n' +
  '# RIGHT (re-normalized 50/30 for single-LLM cells):\n' +
  'cell_score = (mention_rate * 0.625) + (position_quality * 0.375)\n' +
  '\n' +
  '# NOTE: Product decision needed — accept this normalization or keep original\n' +
  '# with the constant. Flag before coding.'
));

children.push(h2('2.7 Topic reassignment retroactively rewrites history'));
children.push(paraMixed([
  bold('Bug: '),
  txt('TV9 says "rename affects display only; topic_id immutable." Edge case matrix says "reassignment → new topic gets samples from this point on." But query joins samples through prompts.topic_id which is mutable. Reassigning a prompt instantly moves ALL historical samples to the new topic.'),
]));
children.push(...code(
  '# Denormalize topic_id onto sample at collection time:\n' +
  'ALTER TABLE samples ADD COLUMN topic_id UUID;\n' +
  '\n' +
  '# On sample insert, snapshot the current topic:\n' +
  'INSERT INTO samples (..., topic_id) VALUES (\n' +
  '    ...,\n' +
  '    (SELECT topic_id FROM prompts WHERE id = %(prompt_id)s)\n' +
  ')\n' +
  '\n' +
  '# Topic query stable across reassignments:\n' +
  'SELECT * FROM samples\n' +
  'WHERE account_id = %s AND topic_id = %s\n' +
  'AND sampled_at >= NOW() - make_interval(days => 7)'
));

children.push(h2('2.8 Warm-up math bug'));
children.push(paraMixed([
  bold('Bug: '),
  txt('range(sample_count // 2) with warm-up sample_count=3 gives 3 // 2 = 1 sample per run × 2 runs/day = 2 samples. V10 says "3 samples days 1-2" — the warm-up never actually happens.'),
]));
children.push(...code(
  '# Fix: distribute 3 samples explicitly across slots\n' +
  'def collect_for_slot(brand, slot):\n' +
  '    for prompt in brand.tracked_prompts:\n' +
  '        if prompt.warmup_remaining > 0 and slot == "am":\n' +
  '            sample_count = 2  # 2 in AM + 1 in PM = 3 for warm-up\n' +
  '        elif prompt.warmup_remaining > 0 and slot == "pm":\n' +
  '            sample_count = 1\n' +
  '        else:\n' +
  '            sample_count = 1  # 1 in AM + 1 in PM = 2 steady-state\n' +
  '        for _ in range(sample_count):\n' +
  '            collect_one(brand, prompt, slot)'
));

children.push(h2('2.9 W/W change threshold blows up for low-visibility brands'));
children.push(paraMixed([
  bold('Bug: '),
  txt('M14 requires |change| ≥ 5% relative to display change. For a brand at visibility 3.2, noise of ±1 point = ±31% relative. Brand oscillates "+38% ↑ / −29% ↓" weekly on pure noise. Your ICP (new D2C brands) is exactly the segment this hurts.'),
]));
children.push(...code(
  '# Add absolute delta guard alongside relative threshold:\n' +
  'if previous is None or previous == 0 or days_of_data < 14:\n' +
  '    display = "—"\n' +
  'elif abs(change) < 5 or abs(current - previous) < 3:\n' +
  '    # FIX: added |absolute delta| >= 3 points\n' +
  '    display = "—"\n' +
  'else:\n' +
  '    arrow = "↑" if change > 0 else "↓"\n' +
  '    display = f"{change:+.1f}% {arrow}"'
));

children.push(h2('2.10 Alias edits create fake W/W jumps'));
children.push(paraMixed([
  bold('Bug: '),
  txt('brand_mentioned is computed at collection time and stored. If customer adds alias "Acme Co" on day 10, new samples detect it but old samples in the same window don\'t. Mention rate ramps over the next week with zero real change, then W/W shows "+51%" the customer doesn\'t deserve.'),
]));
children.push(...code(
  '# On alias change, re-scan trailing 14 days of stored raw responses:\n' +
  'def on_alias_updated(account_id, brand_id, new_aliases):\n' +
  '    samples_in_window = db.query("""\n' +
  '        SELECT id, raw_response FROM samples\n' +
  '        WHERE account_id = %s AND brand_id = %s\n' +
  '        AND sampled_at >= NOW() - INTERVAL \'14 days\'\n' +
  '    """, account_id, brand_id)\n' +
  '\n' +
  '    for sample in samples_in_window:\n' +
  '        new_mention = detect_brand(sample.raw_response, new_aliases)\n' +
  '        new_position = parse_position(sample.raw_response, new_aliases)\n' +
  '        db.update_sample(sample.id, {\n' +
  '            "brand_mentioned": new_mention,\n' +
  '            "position": new_position\n' +
  '        })\n' +
  '\n' +
  '# Store aliases with optimistic locking (V7 said JSON on accounts):\n' +
  'UPDATE accounts SET aliases = %s, aliases_version = aliases_version + 1\n' +
  'WHERE id = %s AND aliases_version = %s  -- prevents lost updates'
));

children.push(pagebreak());

// ═══ 3. SPEC CONTRADICTION RESOLUTIONS ═══
children.push(h1('3. Spec Contradictions to Resolve'));

children.push(h2('3.1 P17 Batch API vs V6 6am/6pm timing'));
children.push(paraMixed([
  bold('Contradiction: '),
  txt('P17 says use Batch API (50% off). V6 says samples at 6am and 6pm UTC sharp. Batch jobs complete anytime within 24h. You cannot control when samples execute if using batch.'),
]));
children.push(makeTable([
  ['Aspect', 'Resolution'],
  ['Sampling windows', 'Redefine V6 as WINDOWS: 6am-10am UTC + 6pm-10pm UTC (each 4h)'],
  ['Batch submission', 'Submit at start of window (6am / 6pm)'],
  ['Batch completion', 'Results land anywhere within window (usually <1h)'],
  ['Sample slot in DB', 'sample_slot = "am" or "pm" (NOT completion timestamp)'],
  ['Days of data calculation', 'Count distinct run_slots, not sampled_at timestamps'],
  ['Fallback if batch fails', 'Retry same window with non-batch (full price)'],
], [2500, 6860]));

children.push(h2('3.2 TV9 immutable topic vs query using prompts.topic_id'));
children.push(paraMixed([
  bold('Contradiction: '),
  txt('TV9 says topic_id immutable + reassignment affects future only. But get_topic_visibility joins through prompts.topic_id which is mutable. Resolved by fix 2.7 above — denormalize topic_id onto sample at collection.'),
]));

// ═══ 4. COST OPTIMIZATIONS ═══
children.push(h1('4. Cost Optimizations'));
children.push(small('Layer these on top of the existing sampling and cost decisions. No feature scope impact.'));

children.push(h2('4.1 Cost math correction'));
children.push(paraMixed([
  bold('Issue: '),
  txt('Original spec claims $5.50/brand Standard, $15/brand Pro. Reconstruction with representative API pricing shows $10 Standard (2 samples/day) — nearly 2× the claim. Perplexity has a $5/1K request fee that is undiscountable and alone is ~$5/brand/month.'),
]));

children.push(h3('Honest per-brand sampling cost (Standard, 15 prompts, 2 samples/day)'));
children.push(makeTable([
  ['Engine', 'Model + rate', '$/call raw', '$/call batched', 'Monthly cost/brand'],
  ['ChatGPT', 'GPT-4o-class API', '$0.0041', '$0.0021', '~$1.90'],
  ['Perplexity', 'Sonar + $5/1K req fee', '$0.0055', 'No batch', '~$5.00'],
  ['Gemini', 'Flash-class', '$0.0010', '$0.0005', '~$0.45'],
  ['Claude', 'Sonnet 4.6', '$0.0062', '$0.0031', '~$2.80'],
  ['Copilot', 'Playwright scrape', '$0 API', 'n/a', '~$1 compute'],
  ['Total (batched where possible)', '', '', '', '~$11/mo'],
], [1500, 2500, 1500, 1500, 2360]));

children.push(paraMixed([
  bold('Action needed: '),
  txt('Choose one — (a) accept $10-11 Standard cost, adjust margin narrative from 81% to 66%; (b) sample cheaper model tiers (gpt-4o-mini, Flash, Haiku) — trades fidelity for cost; (c) drop Standard to 1 sample/day (see 4.3). Do NOT keep claiming $5.50 in pricing docs without a documented approach.'),
]));

children.push(h2('4.2 Apply Batch API to sampling pipeline (not just recommender)'));
children.push(paraMixed([
  bold('Current: '),
  txt('P17 says "Batch API for nightly runs" but spec never states this covers the tracked-engine sampling calls. Sampling is the biggest cost line — batch it.'),
]));
children.push(makeTable([
  ['Provider', 'Batch API available?', 'Discount', 'Latency'],
  ['Anthropic (Claude)', 'Yes', '50%', 'Up to 24h, usually <1h'],
  ['OpenAI (ChatGPT)', 'Yes', '50%', 'Up to 24h, usually <1h'],
  ['Google (Gemini)', 'Yes', '50%', 'Up to 24h'],
  ['Perplexity', 'No', '0%', 'Real-time only'],
  ['Copilot', 'n/a (scraped)', 'n/a', 'n/a'],
], [3000, 2500, 1500, 2360]));
children.push(paraMixed([
  bold('Savings: '),
  txt('~$2/brand/mo (Standard) if all batchable providers switched. Effort: 2-3 days of batch submit/poll code per provider.'),
]));

children.push(h2('4.3 Consider dropping Standard tier to 1 sample/day'));
children.push(paraMixed([
  bold('Rationale: '),
  txt('Standard has no recommender. Display-only. At 1 sample/day, 7-day pool = 525 samples (aggregate ±4%), LLM Matrix cell = 105 samples (clear the ≥50 threshold). Daily refresh claim (P7) is preserved — only samples per refresh drop.'),
]));
children.push(makeTable([
  ['Setting', 'Samples/mo', 'Cost/brand/mo', 'Noise (7-day pool)'],
  ['Standard 2/day (current)', '4,500', '~$10', '±3% overall'],
  ['Standard 1/day (proposed)', '2,250', '~$5-6', '±4% overall'],
  ['Pro 2/day (unchanged)', '9,000', '~$14-16', '±3% overall'],
], [3400, 2000, 2000, 1960]));
children.push(paraMixed([
  bold('Savings: '),
  txt('~$4-5/brand/mo on Standard. Effort: config change (hours). Risk: minimal — noise still below M14\'s 5% W/W display threshold.'),
]));

children.push(h2('4.4 Correct prompt caching claim (P16)'));
children.push(paraMixed([
  bold('Issue: '),
  txt('P16 claims "40% off cached input." Reality: Anthropic prompt caching is 90% off READS. Cache writes cost 1.25×. More importantly: applies only to shared prefixes ≥2K tokens (Sonnet 4.6). Sampling prompts are 50-100 tokens with no shared prefix — cache_control does NOTHING there.'),
]));
children.push(paraMixed([
  bold('Where caching actually helps: '),
  txt('Recommender/brief calls IF the system prompt (brand kit, tone guide, template) is deliberately built ≥2K tokens and kept byte-stable (no timestamps, no per-call IDs in the prefix).'),
]));
children.push(paraMixed([
  bold('Action: '),
  txt('Remove the 40% caching line from P20 cost math. Add design note to Brief Generator: "system prompt must be ≥2K tokens with stable prefix for caching to activate."'),
]));

children.push(h2('4.5 Route classification tasks to Haiku 4.5'));
children.push(paraMixed([
  bold('Current: '),
  txt('P15 says "Sonnet default." Classification-heavy tasks (Intent classifier, topic auto-suggest, Reddit relevance, semantic labels) would default to Sonnet at 3× Haiku pricing ($3/$15 vs $1/$5 per MTok).'),
]));
children.push(...code(
  '# Explicit routing table:\n' +
  'ROUTING = {\n' +
  '    "intent_classify":       "claude-haiku-4-5",\n' +
  '    "topic_auto_suggest":    "claude-haiku-4-5",\n' +
  '    "reddit_relevance":      "claude-haiku-4-5",\n' +
  '    "semantic_dedup":        "claude-haiku-4-5",\n' +
  '    "brief_generation":      "claude-sonnet-4-6",  # customer-facing\n' +
  '    "brief_generation_ymyl": "claude-opus-4-8",    # if kept in V1\n' +
  '}'
));
children.push(paraMixed([
  bold('Savings: '),
  txt('~$0.50-1/brand/mo on Pro. Effort: routing config only.'),
]));

children.push(h2('4.6 Cap sampling output tokens'));
children.push(paraMixed([
  bold('Rationale: '),
  txt('Output tokens dominate per-call cost (400 out ≈ 30× 50 in). Some rank-style responses run 600-800 tokens.'),
]));
children.push(...code(
  '# Cap output at 400 tokens for sampling calls:\n' +
  'response = claude.messages.create(\n' +
  '    model="claude-sonnet-4-6",\n' +
  '    max_tokens=400,\n' +
  '    messages=[{"role": "user", "content": prompt.text}]\n' +
  ')\n' +
  '\n' +
  '# Guard: if truncated mid-list, retry uncapped for that specific prompt\n' +
  '# (otherwise position parsing breaks)\n' +
  'if response.stop_reason == "max_tokens":\n' +
  '    log_truncation(prompt_id, llm)\n' +
  '    response = retry_uncapped(prompt)'
));
children.push(paraMixed([
  bold('Savings: '),
  txt('~10-20% of output spend, ~$0.50-1.50/brand/mo. Effort: 1 day incl. retry guard.'),
]));

children.push(h2('4.7 Cross-customer sample deduplication'));
children.push(paraMixed([
  bold('Rationale: '),
  txt('Two accounts tracking "best running shoes for flat feet" on ChatGPT need one sample, not two. Brand detection is post-processing on stored response, so one response serves every tenant. Key samples by (prompt_hash, llm, sample_slot) with per-account fan-out rows.'),
]));
children.push(...code(
  '# Shared sample pool with per-account fan-out:\n' +
  'CREATE TABLE shared_llm_responses (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    prompt_hash TEXT NOT NULL,\n' +
  '    llm TEXT NOT NULL,\n' +
  '    run_slot TEXT NOT NULL,\n' +
  '    raw_response TEXT NOT NULL,\n' +
  '    UNIQUE (prompt_hash, llm, run_slot)\n' +
  ');\n' +
  '\n' +
  '# Per-account fan-out (brand detection happens here):\n' +
  'CREATE TABLE samples (\n' +
  '    ...\n' +
  '    shared_response_id UUID REFERENCES shared_llm_responses(id),\n' +
  '    brand_mentioned BOOLEAN NOT NULL,\n' +
  '    position INT,\n' +
  '    ...\n' +
  ');\n' +
  '\n' +
  '# Before making an LLM call:\n' +
  'existing = db.query("""\n' +
  '    SELECT id, raw_response FROM shared_llm_responses\n' +
  '    WHERE prompt_hash = %s AND llm = %s AND run_slot = %s\n' +
  '""", prompt_hash, llm, run_slot).first()\n' +
  '\n' +
  'if existing:\n' +
  '    # Reuse — just run brand detection for this account\n' +
  '    create_sample(account_id, brand_id, existing.id, brand_detection(existing.raw_response))\n' +
  'else:\n' +
  '    # New call, store shared response, then fan-out\n' +
  '    response = call_llm(prompt, llm)\n' +
  '    shared_id = store_shared(response)\n' +
  '    create_sample(account_id, brand_id, shared_id, brand_detection(response))'
));
children.push(paraMixed([
  bold('Savings: '),
  txt('0% at customer 1. ~15% at 10 customers in overlapping verticals. ~30% at 20+ customers (D2C beauty, apparel, food will heavily overlap). Effort: 1-2 days if built now; painful retrofit later. Multi-tenancy preserved on the fan-out rows.'),
]));

children.push(pagebreak());

// ═══ 5. OPERATIONAL GAPS ═══
children.push(h1('5. Operational Gaps to Fill'));
children.push(small('These weren\'t in the deep-dive docs but are must-build V1. Nothing here changes feature scope.'));

children.push(h2('5.1 Cost cap enforcement (P20 was a target, not a cap)'));
children.push(...code(
  '# usage_ledger — every LLM call writes a row:\n' +
  'CREATE TABLE usage_ledger (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID,\n' +
  '    model TEXT NOT NULL,\n' +
  '    tokens_in INT NOT NULL,\n' +
  '    tokens_out INT NOT NULL,\n' +
  '    cached_tokens INT DEFAULT 0,\n' +
  '    cost_estimate NUMERIC(10, 6),\n' +
  '    job_type TEXT NOT NULL,  -- sampling / brief_gen / audit / recommend\n' +
  '    created_at TIMESTAMPTZ DEFAULT NOW()\n' +
  ');\n' +
  'CREATE INDEX idx_ledger_account_day ON usage_ledger\n' +
  '  (account_id, DATE(created_at));\n' +
  '\n' +
  '# Before any batch dispatch:\n' +
  'def check_cost_cap(account_id):\n' +
  '    today_spend = db.query("""\n' +
  '        SELECT SUM(cost_estimate) FROM usage_ledger\n' +
  '        WHERE account_id = %s AND created_at >= CURRENT_DATE\n' +
  '    """, account_id).scalar() or 0\n' +
  '    tier_daily_limit = get_tier_daily_limit(account_id)  # 2x expected\n' +
  '\n' +
  '    if today_spend > tier_daily_limit:\n' +
  '        alert(f"Cost cap hit for {account_id}: ${today_spend}")\n' +
  '        return "PAUSE_DISCRETIONARY"  # skip brief gen; sampling continues\n' +
  '    if today_spend > tier_daily_limit * 0.8:\n' +
  '        log_warn(f"80% of cap for {account_id}")\n' +
  '    return "OK"\n' +
  '\n' +
  '# Global kill switch:\n' +
  'if os.environ.get("CLERAEO_KILL_SWITCH") == "true":\n' +
  '    logger.critical("KILL SWITCH ACTIVE")\n' +
  '    sys.exit(0)'
));

children.push(h2('5.2 Provider outage handling'));
children.push(...code(
  'CREATE TABLE collection_runs (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    provider TEXT NOT NULL,\n' +
  '    run_window TEXT NOT NULL,  -- 2026-07-04:am\n' +
  '    expected_samples INT NOT NULL,\n' +
  '    completed_samples INT DEFAULT 0,\n' +
  '    failed_samples INT DEFAULT 0,\n' +
  '    status TEXT DEFAULT \'running\',  -- running / healthy / degraded / failed\n' +
  '    started_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    completed_at TIMESTAMPTZ\n' +
  ');\n' +
  '\n' +
  '# After window closes:\n' +
  'def finalize_run(run_id):\n' +
  '    run = db.get_run(run_id)\n' +
  '    rate = run.completed_samples / run.expected_samples\n' +
  '    run.status = "failed" if rate < 0.5 else\\\n' +
  '                 "degraded" if rate < 0.8 else "healthy"\n' +
  '\n' +
  '# Visibility formula excludes degraded providers from llm_coverage:\n' +
  'def get_active_llms_in_window(window):\n' +
  '    return {r.provider for r in db.get_runs(window)\n' +
  '            if r.status in ("healthy", "degraded")}'
));

children.push(h2('5.3 Rate limit + thundering herd'));
children.push(...code(
  '# BullMQ rate limiter per provider (Redis-backed):\n' +
  'queue.limiter = { max: 100, duration: 1000 }  # 100 req/sec\n' +
  '\n' +
  '# Exponential backoff with jitter on 429:\n' +
  'retry_delay = min(60, 2 ** attempt + random.random() * 5)\n' +
  '\n' +
  '# Jitter first-run scheduling per account across ±90 min:\n' +
  '# Otherwise all 50-500 accounts fire at 06:00:00 UTC\n' +
  'first_run_time = window_start + timedelta(\n' +
  '    minutes=random.randint(0, 90)\n' +
  ')'
));

children.push(h2('5.4 Observability minimum viable set (day 1)'));
children.push(makeTable([
  ['Metric', 'Alert threshold'],
  ['Sample completeness per (provider, window)', '<95%'],
  ['Provider error rate (429 / 5xx / timeout split)', '>5% sustained 10 min'],
  ['Daily LLM spend per account (from usage_ledger)', 'Any account >80% cap'],
  ['BullMQ queue depth + oldest job age', 'Depth >1000 OR age >30 min'],
  ['Dead-letter queue count', '>0 sustained 5 min'],
  ['p95 dashboard query latency', '>2s'],
  ['Indeterminate response rate per provider (V12)', 'Spike >2× baseline'],
  ['Position >10 log volume (M10)', 'Spike >2× baseline'],
  ['Sample duplicate insert attempts (ON CONFLICT hits)', '>0 sustained'],
], [5000, 4360]));

children.push(h2('5.5 samples table indexing + partitioning'));
children.push(...code(
  '-- Monthly partitioning:\n' +
  'CREATE TABLE samples (\n' +
  '    ...\n' +
  ') PARTITION BY RANGE (sampled_at);\n' +
  '\n' +
  'CREATE TABLE samples_2026_07 PARTITION OF samples\n' +
  '    FOR VALUES FROM (\'2026-07-01\') TO (\'2026-08-01\');\n' +
  '-- Automate with cron or pg_partman.\n' +
  '\n' +
  '-- Indexes:\n' +
  'CREATE INDEX idx_samples_account_brand_time ON samples\n' +
  '    (account_id, brand_id, sampled_at DESC);\n' +
  'CREATE INDEX idx_samples_brand_llm_time ON samples\n' +
  '    (brand_id, llm, sampled_at DESC);\n' +
  'CREATE INDEX idx_samples_topic_time ON samples (topic_id, sampled_at DESC)\n' +
  '    WHERE topic_id IS NOT NULL;'
));

children.push(h2('5.6 Backup + retention'));
children.push(makeTable([
  ['Item', 'Policy'],
  ['Postgres backup', 'Managed PITR (RDS/Supabase/etc.), test restore weekly'],
  ['Raw response text', '90 days retention (enables parser re-runs + disputes)'],
  ['Extracted sample fields', 'Indefinite (aggregations depend on it)'],
  ['usage_ledger', '3 years (billing audit trail)'],
  ['collection_runs', '90 days (matches raw response retention)'],
  ['Migration policy', 'Test on staging with 30-day-old snapshot; documented rollback'],
], [2500, 6860]));

children.push(pagebreak());

// ═══ 6. STATE CHANGE LIFECYCLE ═══
children.push(h1('6. State Change Lifecycle (Missing from Deep-Dives)'));
children.push(small('Handling for events that mutate scoring inputs mid-window.'));

children.push(makeTable([
  ['Event', 'Handling'],
  ['Alias added/removed', 'Re-scan brand_mentioned on trailing 14 days of stored raw responses (regex over stored text)'],
  ['Prompt added mid-week', '"Collecting..." for 3 days; excluded from W/W denominator until 14d history'],
  ['Prompt deleted', 'Freeze samples (do not delete); exclude from denominator going forward'],
  ['Prompt reassigned to new topic', 'Denormalized topic_id keeps historical samples with old topic (fix 2.7)'],
  ['Topic renamed', 'Display-only rename; topic_id immutable'],
  ['Topic deleted with prompts', 'Prompts move to "Untagged"; historical samples reference deleted topic_id (kept)'],
  ['Tier downgrade (Pro→Standard)', 'Freeze extra prompts; sample count drops per new tier from next window'],
  ['Tier upgrade (Standard→Pro)', 'Retroactively upgrade sampling from next window; do not backfill'],
  ['Brand added (competitor tracked)', '"Collecting..." for first 3 days; excluded from Industry Ranking until 7d'],
  ['Brand deleted', 'Freeze samples; retain for 90 days (audit trail)'],
], [3200, 6160]));

// ═══ 7. NUMBERED FIX INDEX ═══
children.push(h1('7. Numbered Fix Index'));
children.push(small('Quick reference of every fix in this doc for engineering to tick off.'));

children.push(makeTable([
  ['#', 'Fix', 'Section', 'Effort'],
  ['1', 'SQL parameterization + injection guards', '2.1', '2-3 hrs'],
  ['2', 'account_id in every query path + RLS', '2.2', '3-4 hrs + 2 hrs RLS'],
  ['3', 'Sampling job idempotency (unique constraint + jobId)', '2.3', '4-6 hrs'],
  ['4', 'compute_visibility empty-sequence + None guards', '2.4', '2-3 hrs'],
  ['5', 'Dynamic llm_coverage denominator', '2.5', '1 day'],
  ['6', 'LLM Matrix per-cell formula re-normalized', '2.6', '1 hr + decision'],
  ['7', 'Topic reassignment — denormalize topic_id', '2.7', '4-6 hrs + migration'],
  ['8', 'Warm-up math fix (explicit slot distribution)', '2.8', '1 hr'],
  ['9', 'W/W absolute delta guard for low-vis brands', '2.9', '1 hr'],
  ['10', 'Alias re-scan on edit + optimistic locking', '2.10', '1-2 days'],
  ['11', 'P17 vs V6 — windows not instants', '3.1', '2 days'],
  ['12', 'Cost math correction ($10 Standard, not $5.50)', '4.1', 'Decision'],
  ['13', 'Batch API on sampling pipeline', '4.2', '2-3 days'],
  ['14', 'Standard tier 1 sample/day option', '4.3', 'Hours'],
  ['15', 'Correct prompt caching claim (P16)', '4.4', 'Docs update'],
  ['16', 'Route classification to Haiku', '4.5', '1 hr'],
  ['17', 'Cap sampling output tokens ~400', '4.6', '1 day'],
  ['18', 'Cross-customer sample dedup', '4.7', '1-2 days'],
  ['19', 'usage_ledger + cost cap enforcement', '5.1', '2-3 days'],
  ['20', 'collection_runs + provider outage handling', '5.2', '3 days'],
  ['21', 'Rate limiter + jitter across ±90 min', '5.3', '1 day'],
  ['22', 'Observability MVP set', '5.4', '2-3 days'],
  ['23', 'samples table indexes + partitioning', '5.5', '1 day'],
  ['24', 'PITR backups + retention policy', '5.6', '1-2 days'],
  ['25', 'State change lifecycle handlers', '6', '2-3 days'],
], [400, 4500, 1200, 3260]));

// Build document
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
  console.log(`Generated: ${OUTPUT}`);
});
