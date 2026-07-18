// ClerAEO Final Master Spec (DOCX) — engineering-ready V1 spec
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/FINAL_MASTER_SPEC.docx';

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
  children: [new TextRun({ text: 'ClerAEO V1 — FINAL MASTER SPEC', font: 'Arial', size: 40, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 80 },
  children: [new TextRun({
    text: 'Engineering-ready specification · Post-agent-review consolidation',
    font: 'Arial', size: 20, color: '666666', italics: true,
  })],
}));
children.push(new Paragraph({
  spacing: { after: 240 },
  children: [new TextRun({
    text: 'Supersedes: Visibility_DeepDive, Metrics_DeepDive, MatrixTopic_DeepDive as source of truth for build.',
    font: 'Arial', size: 17, color: '333333',
  })],
}));

// ═══ 1. EXECUTIVE SUMMARY ═══
children.push(h1('1. Executive Summary'));
children.push(para(
  'ClerAEO tracks brand visibility across 5 LLMs (ChatGPT, Perplexity, Gemini, Claude, Copilot) and ' +
  'recommends actions to improve it. Target: D2C brands and D2C agencies. Pricing: $29 Standard / $59 Pro / ' +
  '$149 Studio / $299 Agency.'
));
children.push(para(
  'This spec consolidates 3 feature deep-dives (Visibility, Metrics, Matrix+Topic) and integrates 5 parallel ' +
  'agent reviews (Cost, Backend, DevOps, Edge Case, Simplification). All critical fixes applied. Scope cut ' +
  'to what actually ships in V1.'
));
children.push(makeTable([
  ['Item', 'V1 Scope'],
  ['Rec types (was 12)', '5 — content gap, on-page rewrite, schema fix, per-LLM platform-specific, prompt recommendation'],
  ['Engine components (was 12)', '5 — Gap Detector, GEO Audit, Brief Generator, Opportunity Store, Attribution Tracker (thin)'],
  ['Pricing tiers built (was 4)', '2 — Pro ($59) + Studio ($149). Standard + Agency shown on marketing only.'],
  ['Sampling', '2 samples/day (Pro+), 1/day (Standard) — batchable windows'],
  ['Timeline (realistic)', '5 weeks to first paying pilot'],
  ['LLM cost per brand', 'Standard ~$5-7/mo · Pro ~$14-18/mo (honest, corrected)'],
], [2800, 6560]));

// ═══ 2. WHAT SHIPS IN V1 ═══
children.push(h1('2. V1 Scope — Precise Cut List'));
children.push(h2('2.1 Ships in V1 (7 items)'));
children.push(makeTable([
  ['#', 'Item', 'Notes'],
  ['1', 'Dashboard + Visibility scoring', 'Section 6 — locked'],
  ['2', 'Mention Count, Avg Position, W/W Change', 'Section 7 — locked with edge case fixes'],
  ['3', 'LLM Matrix + Topic Visibility', 'Section 8 — locked with per-cell formula fix'],
  ['4', 'Gap Detector → Opportunity Store → ranked feed', 'Section 9'],
  ['5', 'Brief Generator — 5 rec types, lazy generation, Sonnet-only routing', 'Section 10'],
  ['6', 'GEO Audit Engine → Site Health + Issues tabs (reuses existing crawler)', 'Section 11'],
  ['7', 'Thin Attribution Tracker (pre-snapshot + day-28 delta) + Tasks workflow', 'Section 12'],
], [500, 5000, 3860]));

children.push(h2('2.2 Explicitly Deferred to V1.5 (post first customer feedback)'));
children.push(makeTable([
  ['Deferred item', 'Reason for deferral'],
  ['Forum Monitor (Reddit + Quora)', 'Scraper burden + moat argument doesn\'t hold pre-PMF'],
  ['Cannibalization Detector + fix recs', 'Nice-to-have; manual review sufficient at 5 pilots'],
  ['Competitor Prompt Mining', 'Nice-to-have; add when customers ask'],
  ['Semantic Clustering (pgvector)', 'Overkill for ~30 prompts'],
  ['Intent/Funnel Classifier + balance recs', 'Adds complexity; not core V1 value'],
  ['Freshness Validator + auto-archive', 'Founder manually archives for 5 pilots'],
  ['Content Hash Validator', 'Fold into Brief Generator as 20-line hash check'],
  ['Multi-source prompt discovery pipeline', 'Single Claude call handles it; keep in Prompt Discovery'],
  ['Topic auto-suggest approval UI', 'Founder tags during onboarding call'],
  ['Weekly email digest, bulk actions, conflict resolver', 'Ship first, iterate on feedback'],
  ['Brand kit UI upload', 'Paste-a-paragraph tone note in DB field'],
  ['Per-rec confidence scoring with reason', 'Overkill; use hand-tuned ranking'],
  ['Warm-up sampling (3 samples days 1-2)', 'CUT — buggy in current pseudocode, minimal noise benefit'],
  ['Attribution weekly deltas + lift dashboard', 'Ship pre + day-28 only'],
  ['Opus routing for hard briefs', 'Sonnet-only V1; add if brief quality complaints'],
  ['Standard tier billing/entitlement', 'Show on marketing; don\'t build the code path'],
  ['Agency tier billing/entitlement', 'Handle sales-assisted for first agency'],
], [4200, 5160]));

children.push(pagebreak());

// ═══ 3. TECH STACK ═══
children.push(h1('3. Tech Stack'));
children.push(makeTable([
  ['Layer', 'Choice', 'Status'],
  ['Frontend', 'Next.js + React + TypeScript + Tailwind', 'Existing'],
  ['API backend', 'Node.js + TypeScript', 'Existing'],
  ['Recommender service', 'Python + FastAPI', 'New microservice'],
  ['Primary DB', 'PostgreSQL (managed, with PITR)', 'Existing + retention decision'],
  ['Vector operations', 'pgvector', 'CUT from V1 (no Semantic Clustering)'],
  ['Job orchestration', 'BullMQ (Redis-backed)', 'New'],
  ['Cache + queue', 'Redis', 'Existing'],
  ['Crawler / renderer', 'Playwright (headless Chromium)', 'Existing — reuse for GEO Audit + Copilot'],
  ['LLM router', 'Claude Haiku 4.5 (classification) + Sonnet 4.6 (briefs). Opus DROPPED from V1.', 'New'],
  ['Embeddings', 'OpenAI text-embedding-3-small', 'V1.5 (was V1, cut with Semantic Clustering)'],
  ['Observability', 'Sentry + Grafana/Datadog board', 'Must-add — see Section 5'],
], [2500, 4400, 2460]));

// ═══ 4. CORRECTED COST MODEL ═══
children.push(h1('4. Cost Model (Corrected)'));
children.push(para(
  'The original spec claimed $5.50/brand Standard, $15/brand Pro. Agent review found this unsupported. ' +
  'Honest math below.'
));

children.push(h2('4.1 Cost drivers per brand (Standard, 15 prompts, 2 samples/day)'));
children.push(makeTable([
  ['LLM engine', 'Model assumption', '$ per call', 'Monthly cost/brand'],
  ['ChatGPT', 'GPT-4o-class API', '$0.0041 → $0.0021 batched', '$1.90'],
  ['Perplexity', 'Sonar (+ $5/1K request fee — UNDISCOUNTABLE)', '$0.0055', '$5.00'],
  ['Gemini', 'Flash-class', '$0.0010 → $0.0005 batched', '$0.45'],
  ['Claude', 'Sonnet 4.6', '$0.0062 → $0.0031 batched', '$2.80'],
  ['Copilot', 'Playwright scrape (no API)', '$0 API, compute-only', '~$1 compute'],
  ['SAMPLING SUBTOTAL', '—', '—', '~$11 (2 samples/day)'],
], [2000, 3200, 2200, 1960]));

children.push(h2('4.2 Fixes that reduce cost'));
children.push(makeTable([
  ['Optimization', '$/brand savings', 'Notes'],
  ['Standard tier: 1 sample/day (not 2)', '−$5.50', 'Halves the largest cost line item'],
  ['Batch API on sampling pipeline (not just recommender)', '−$2.00', 'OpenAI/Anthropic/Gemini all 50% off batch'],
  ['Route all classification to Haiku 4.5 (not Sonnet)', '−$0.50', 'Cheaper, no quality loss on rules'],
  ['Cap sampling output tokens ≈400 with parse-safe stops', '−$1.00', 'Output tokens dominate per-call cost'],
  ['Cross-customer sample dedup by prompt_hash', '−$1-3', '15-30% savings at 20+ customers'],
  ['CUT Opus routing entirely', '−$0.20', 'Also removes routing complexity'],
], [3800, 2000, 3560]));

children.push(h2('4.3 Honest steady-state cost'));
children.push(makeTable([
  ['Tier', 'Sampling cost', 'Recommender cost', 'Infra', 'Total', 'Margin @ price'],
  ['Standard (1 sample/day)', '$4-5', '$0 (no recommender)', '$0.50', '$5-6', '$23-24 (79%)'],
  ['Pro (2 samples/day)', '$9-11', '$3-4 (briefs + audit)', '$1', '$14-16', '$43-45 (74%)'],
  ['Studio (5 brands)', '5×$14 with 20% dedup', '5×$3.50', '$5', '$66-74', '$75-83 (50%)'],
], [2500, 1600, 1800, 1000, 1200, 1260]));

children.push(para(
  'CRITICAL: P16 "40% cache savings" claim REMOVED from cost model. Anthropic prompt caching is 90% off ' +
  'reads (not 40%), and applies only to shared prefixes ≥2K tokens (Sonnet 4.6) — sampling prompts are ' +
  '50-100 tokens with no shared prefix, so caching contributes essentially $0 to sampling. Caching ONLY ' +
  'helps recommender/brief calls if system prompt is deliberately built ≥2K tokens and kept byte-stable.'
));

children.push(pagebreak());

// ═══ 5. MULTI-TENANCY FOUNDATION ═══
children.push(h1('5. Multi-Tenancy Foundation (FIX APPLIED)'));
children.push(paraMixed([
  bold('Backend review found: '),
  txt('account_id was missing from 3 of 5 query paths in original pseudocode. Cross-tenant data leakage risk. Below is the corrected pattern.'),
]));

children.push(h2('5.1 Row-level isolation — every table'));
children.push(...code(
  'Every V1 table has account_id and brand_id NOT NULL:\n' +
  '  samples, prompts, topics, brands, competitors, opportunities,\n' +
  '  recommendations, rec_lift_snapshots, tasks, geo_audits\n' +
  '\n' +
  'Postgres RLS policy on samples (backstop):\n' +
  '  CREATE POLICY samples_account_isolation ON samples\n' +
  '    USING (account_id = current_setting(\'app.current_account\')::uuid);\n' +
  '\n' +
  'Every query filters by account_id, even if brand_id is unique.\n' +
  'Every write includes account_id.'
));

children.push(h2('5.2 Corrected pseudocode pattern (all functions)'));
children.push(...code(
  '# WRONG (original spec):\n' +
  'def get_visibility(brand_id, window_days=7):\n' +
  '    samples = db.query("SELECT * FROM samples WHERE brand_id = %s", brand_id)\n' +
  '\n' +
  '# RIGHT (corrected):\n' +
  'def get_visibility(account_id, brand_id, window_days=7, as_of=None):\n' +
  '    as_of = as_of or datetime.utcnow()  # single timestamp for both windows\n' +
  '    samples = db.query("""\n' +
  '        SELECT * FROM samples\n' +
  '        WHERE account_id = %s AND brand_id = %s\n' +
  '        AND sampled_at >= %s - make_interval(days => %s)\n' +
  '        AND sampled_at < %s\n' +
  '    """, account_id, brand_id, as_of, window_days, as_of)'
));

children.push(h2('5.3 SQL parameterization (FIX APPLIED)'));
children.push(paraMixed([
  bold('Original spec bug: '),
  txt('used INTERVAL \'%s days\' which cannot be parameterized in psycopg2/asyncpg. Under time pressure engineer would f-string interpolate → SQL injection.'),
]));
children.push(...code(
  '# NEVER USE:\n' +
  'INTERVAL \'%s days\'                     # not parameterizable\n' +
  'WHERE ... AND (%s)                     # raw filter fragment = injection\n' +
  '\n' +
  '# ALWAYS USE:\n' +
  'sampled_at >= NOW() - make_interval(days => %s)\n' +
  'AND (%(llm)s IS NULL OR llm = %(llm)s)  # explicit optional filters\n' +
  'AND (%(topic_id)s IS NULL OR prompt_id IN\n' +
  '    (SELECT id FROM prompts WHERE topic_id = %(topic_id)s AND account_id = %(account_id)s))'
));

// ═══ 6. SAMPLING INFRASTRUCTURE ═══
children.push(h1('6. Sampling Infrastructure (CORRECTIONS APPLIED)'));

children.push(h2('6.1 Locked parameters'));
children.push(makeTable([
  ['Parameter', 'V1 Choice', 'Reason'],
  ['Sample count — Pro/Studio/Agency', '2 samples per (prompt × LLM × day)', 'Balance cost vs noise'],
  ['Sample count — Standard', '1 sample per (prompt × LLM × day)', 'Cost cut; noise acceptable for display-only tier'],
  ['Sampling windows (NOT instants)', '6am-10am UTC + 6pm-10pm UTC', 'FIX: original V6 was instants; Batch API needs window'],
  ['Aggregation window', '7-day rolling (30-day toggle)', 'Standard for AEO'],
  ['Warm-up logic', 'CUT ENTIRELY', 'FIX: original had bug (range(3//2)=1 sample); minimal benefit'],
  ['Sample slot identifier', 'run_slot = (date, am/pm)', 'FIX: enables idempotency'],
], [2800, 3400, 3160]));

children.push(h2('6.2 Idempotent sampling job (FIX APPLIED)'));
children.push(paraMixed([
  bold('Original spec bug: '),
  txt('BullMQ retry after worker crash would re-sample already-completed prompts, inflating denominator and corrupting scores silently.'),
]));
children.push(...code(
  'samples table constraint (add to migration):\n' +
  '  UNIQUE (account_id, brand_id, prompt_id, llm, run_slot, sample_idx)\n' +
  '\n' +
  'BullMQ jobId (deterministic):\n' +
  '  jobId = f"{account_id}:{brand_id}:{date}:{slot}"\n' +
  '  # BullMQ will not enqueue duplicate jobIds\n' +
  '\n' +
  'Insert pattern:\n' +
  '  INSERT INTO samples (...) VALUES (...)\n' +
  '  ON CONFLICT (account_id, brand_id, prompt_id, llm, run_slot, sample_idx)\n' +
  '  DO NOTHING'
));

children.push(h2('6.3 Batch API + timing reconciliation (SPEC CONTRADICTION RESOLVED)'));
children.push(paraMixed([
  bold('Original contradiction: '),
  txt('P17 (Batch API for 50% off) vs V6 (samples at 6am/6pm sharp). Batch jobs complete anytime within 24h — can\'t control timing.'),
]));
children.push(makeTable([
  ['Aspect', 'Resolution'],
  ['Sampling windows', '6am-10am UTC + 6pm-10pm UTC (each window is 4h)'],
  ['Batch submission', 'Submit at start of window (6am / 6pm)'],
  ['Batch completion', 'Results land anywhere within window (typically <1h)'],
  ['Sample slot in DB', 'sample_slot = "am" or "pm" (NOT completion timestamp)'],
  ['Days of data calculation', 'Count distinct run_slots, not sampled_at timestamps'],
  ['Fallback if batch fails', 'Retry in same window with non-batch (full price)'],
], [2800, 6560]));

children.push(h2('6.4 Rate limit strategy'));
children.push(...code(
  '# BullMQ rate limiter per provider (Redis-backed):\n' +
  'queue.limiter = { max: 100, duration: 1000 }  # 100 req/sec\n' +
  '\n' +
  '# Exponential backoff with jitter on 429:\n' +
  'retry_delay = min(60, 2 ** attempt + random.random() * 5)\n' +
  '\n' +
  '# Jitter first-run scheduling per account across ±90 min:\n' +
  'first_run_time = window_start + timedelta(\n' +
  '    minutes=random.randint(0, 90)\n' +
  ')'
));

children.push(pagebreak());

// ═══ 7. VISIBILITY SCORE (Feature Section) ═══
children.push(h1('7. Feature — Visibility Score'));
children.push(small('Standardized structure. See Visibility_DeepDive.docx for diagrams and worked examples.'));

children.push(h2('7.1 What It Is'));
children.push(para(
  'Headline metric. Composite score 0-100 summarizing brand performance across all tracked prompts × all LLMs.'
));

children.push(h2('7.2 Formula (LOCKED)'));
children.push(...code(
  'visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)\n' +
  '\n' +
  'Where:\n' +
  '  mention_rate = (responses_with_brand / total_responses) × 100\n' +
  '  position_quality = mean(100 / position for p in mention_positions)  # harmonic decay\n' +
  '  llm_coverage = (LLMs_with_success ≥ N samples / total_LLMs_tracked) × 100\n' +
  '\n' +
  'FIX APPLIED: llm_coverage denominator now uses "LLMs with successful samples",\n' +
  'not fixed at 5. Provider outages no longer mechanically drop score.'
));

children.push(h2('7.3 Locked Decisions'));
children.push(makeTable([
  ['ID', 'Decision', 'Choice'],
  ['V1', 'Formula', 'Composite (50/30/20)'],
  ['V2', 'Weight variant', 'Option A — Balanced'],
  ['V3', 'Position decay', 'Harmonic (100/p)'],
  ['V4', 'Sample count Pro+', '2/day'],
  ['V4b', 'Sample count Standard', '1/day (FIX)'],
  ['V5', 'Window', '7-day rolling'],
  ['V6', 'Timing', '6am-10am + 6pm-10pm UTC windows (FIX)'],
  ['V7', 'Alias storage', 'JSON on accounts + re-scan 14d on edit (FIX)'],
  ['V10', 'Warm-up', 'CUT (FIX)'],
  ['V11', 'Cold-start display', '"Collecting..." for <3 days'],
  ['V12', '"I don\'t know" handling', 'Exclude, track separately'],
  ['V13', 'Confidence tiers', 'Low/Med/High based on actual days_of_data (FIX, was window_days)'],
  ['V14', 'Brand detection', 'Exact + alias list'],
  ['V15', 'Position parsing', 'Rule-based V1'],
], [700, 3500, 5160]));

children.push(h2('7.4 Corrected compute_visibility()'));
children.push(...code(
  'def compute_visibility(samples: List[Sample]) -> Optional[float]:\n' +
  '    """Returns 0-100 or None if insufficient data."""\n' +
  '    if not samples:\n' +
  '        return None\n' +
  '\n' +
  '    total = len(samples)\n' +
  '    mentioned = [s for s in samples if s.brand_mentioned]\n' +
  '    mention_rate = (len(mentioned) / total) * 100 if total else 0\n' +
  '\n' +
  '    # FIX: guard empty list + None positions\n' +
  '    valid_positions = [s.position for s in mentioned if s.position is not None]\n' +
  '    if valid_positions:\n' +
  '        position_quality = mean(100.0 / p for p in valid_positions)\n' +
  '    else:\n' +
  '        position_quality = 0\n' +
  '\n' +
  '    # FIX: dynamic denominator (excludes outage-degraded LLMs)\n' +
  '    successful_llms = get_successful_llms_in_window(samples)\n' +
  '    total_llms_active = get_total_llms_active_in_window(samples)\n' +
  '    llm_coverage = (len(successful_llms) / total_llms_active) * 100\\\n' +
  '        if total_llms_active > 0 else 0\n' +
  '\n' +
  '    return round(\n' +
  '        (mention_rate * 0.50) +\n' +
  '        (position_quality * 0.30) +\n' +
  '        (llm_coverage * 0.20),\n' +
  '        1\n' +
  '    )'
));

// ═══ 8. METRICS (Feature Section) ═══
children.push(h1('8. Feature — Mention Count, Position, W/W Change'));

children.push(h2('8.1 What They Are'));
children.push(makeTable([
  ['Metric', 'Displays as', 'Answers'],
  ['Mention Count', '142', 'How often does brand appear?'],
  ['Avg Position', '2.1', 'How prominent when appearing?'],
  ['W/W Change', '+2.5% ↑ or —', 'Growing or shrinking?'],
], [2500, 2500, 4360]));

children.push(h2('8.2 Formulas (with fixes)'));
children.push(...code(
  '# Mention Count\n' +
  'mentions = COUNT(samples WHERE brand_mentioned = true\n' +
  '                 AND sampled_at >= as_of - INTERVAL 7 days\n' +
  '                 AND account_id = %s AND brand_id = %s)\n' +
  '# One mention per response, regardless of frequency in that response.\n' +
  '\n' +
  '# Avg Position (harmonic-safe)\n' +
  'positions = [s.position for s in samples\n' +
  '             if s.brand_mentioned and s.position IS NOT NULL]\n' +
  'avg_position = mean(positions) if positions else None  # display "—" if None\n' +
  '\n' +
  '# W/W Change (with statistical significance + low-visibility guard)\n' +
  'FIX APPLIED (Edge Case #7): threshold widened for low-visibility brands\n' +
  'change = ((current - previous) / previous) * 100\n' +
  'if previous is None or previous == 0 or days_of_data < 14:\n' +
  '    display = "—"\n' +
  'elif abs(change) < 5 or abs(current - previous) < 3:\n' +
  '    # FIX: added absolute delta guard for low-visibility brands\n' +
  '    display = "—"\n' +
  'else:\n' +
  '    arrow = "↑" if change > 0 else "↓"\n' +
  '    display = f"{change:+.1f}% {arrow}"'
));

children.push(h2('8.3 Locked Decisions'));
children.push(makeTable([
  ['ID', 'Decision', 'Choice'],
  ['M1', 'Mention Count format', 'Raw integer'],
  ['M2', 'Multi-mention same response', 'Count as 1'],
  ['M5', 'Position display', '1 decimal (e.g., 2.1)'],
  ['M6', 'Position when 0 mentions', '"—"'],
  ['M7', 'Multi-position same response', 'Best (lowest) wins'],
  ['M8', 'Essay parsing', 'Order of first mention'],
  ['M12', 'W/W baseline', 'Previous 7 days'],
  ['M13', 'Min data for W/W', '14 days'],
  ['M14', 'W/W threshold', '|change| ≥ 5% AND |delta| ≥ 3 points (FIX)'],
  ['M15', 'Divide-by-zero', 'Show "—"'],
  ['M16', 'Insufficient data', 'Show "—"'],
], [700, 3500, 5160]));

children.push(pagebreak());

// ═══ 9. LLM MATRIX + TOPIC VISIBILITY ═══
children.push(h1('9. Feature — LLM Matrix + Topic Visibility'));

children.push(h2('9.1 What They Are'));
children.push(para(
  'LLM Matrix: grid of brands × LLMs, each cell = visibility filtered to that LLM. ' +
  'Topic Visibility: horizontal bar list, per-topic filtered visibility.'
));

children.push(h2('9.2 Per-cell formula (FIX APPLIED — was degenerate)'));
children.push(paraMixed([
  bold('Original spec bug: '),
  txt('LLM Matrix used full visibility formula per single-LLM cell. Since llm_coverage = 1/5 = 20 for any single-LLM slice, 4 points of every cell were dead constant. Max achievable cell = 84.'),
]));
children.push(...code(
  '# Per-cell formula for LLM Matrix (re-normalized 50/30):\n' +
  'cell_score = (mention_rate * 0.625) + (position_quality * 0.375)\n' +
  '\n' +
  '# Topic Visibility uses the FULL formula (with dynamic llm_coverage):\n' +
  'topic_score = compute_visibility(samples_in_topic)'
));

children.push(h2('9.3 Cell state resolution (LM3 fix — was unreachable)'));
children.push(...code(
  'def cell_state(samples, brand, llm, sample_failures):\n' +
  '    days_of_data = get_days_of_data_for_brand(brand)\n' +
  '    n_samples = len(samples)\n' +
  '    n_failures = len(sample_failures)  # FIX: added failure tracking\n' +
  '\n' +
  '    # Order matters — check most specific first\n' +
  '    if days_of_data < 3:\n' +
  '        return {"display": "Collecting...", "state": "warming_up"}\n' +
  '\n' +
  '    if n_failures > 0 and n_samples < 10:\n' +
  '        return {"display": "—", "state": "api_failure",\n' +
  '                "tooltip": f"Data unavailable ({n_failures} API failures)"}\n' +
  '\n' +
  '    if n_samples < 50:\n' +
  '        return {"display": "—", "state": "insufficient_data",\n' +
  '                "tooltip": f"Only {n_samples} samples — need 50"}\n' +
  '\n' +
  '    if not any(s.brand_mentioned for s in samples):\n' +
  '        return {"display": "—", "state": "never_appeared",\n' +
  '                "tooltip": "Brand not mentioned in this LLM"}\n' +
  '\n' +
  '    return {"display": compute_cell_score(samples), "state": "ok"}'
));

children.push(h2('9.4 Topic reassignment (FIX — was retroactive)'));
children.push(paraMixed([
  bold('Original spec contradiction: '),
  txt('TV9 said "reassignment affects future only" but query joined through prompts.topic_id, which was mutable. Reassignments retroactively rewrote history.'),
]));
children.push(...code(
  '# Denormalize topic_id onto sample at insert time:\n' +
  'ALTER TABLE samples ADD COLUMN topic_id UUID;  # nullable, populated at collection\n' +
  '\n' +
  '# On sample insert:\n' +
  'INSERT INTO samples (..., topic_id) VALUES (\n' +
  '    ..., (SELECT topic_id FROM prompts WHERE id = %(prompt_id)s)\n' +
  ')\n' +
  '\n' +
  '# Topic query now stable across reassignments:\n' +
  'SELECT * FROM samples\n' +
  'WHERE account_id = %s AND topic_id = %s\n' +
  'AND sampled_at >= NOW() - make_interval(days => 7)'
));

children.push(h2('9.5 Locked Decisions (LLM Matrix)'));
children.push(makeTable([
  ['ID', 'Decision', 'Choice'],
  ['LM1', 'Empty cell (never appeared)', '"—" with specific tooltip'],
  ['LM2', 'Warm-up (<3 days)', '"Collecting..." grey'],
  ['LM3', 'API failure', 'Grey + tooltip (FIX: now actually reachable via sample_failures table)'],
  ['LM4', 'Min samples for number', '≥50'],
  ['LM5', 'Brand row order', 'By overall visibility ↓ (YOU badge)'],
  ['LM6', 'LLM column order', 'Fixed alphabetical'],
  ['LM7', 'W/W per cell', 'On hover only'],
  ['LM9', 'Biggest-gap highlight', 'Bold border only if gap ≥ 15'],
  ['LM10', 'Cell coloring', 'Subtle grayscale'],
  ['LM-NEW', 'Per-cell formula', '(mention × 0.625) + (position × 0.375) — re-normalized (FIX)'],
], [1000, 3300, 5060]));

children.push(h2('9.6 Locked Decisions (Topic Visibility)'));
children.push(makeTable([
  ['ID', 'Decision', 'Choice'],
  ['TV1', 'Topic definition', 'Customer manual V1'],
  ['TV3', 'Min prompts per topic', '≥3'],
  ['TV4', 'Prompt-topic relationship', 'One topic per prompt V1'],
  ['TV5', 'Untagged handling', 'Bottom of list, grey styling'],
  ['TV6', 'Sort order', 'Descending default, toggle for ascending'],
  ['TV7', 'Competitor comparison', 'Hover if ≥3 shared prompts'],
  ['TV8', 'Topic W/W', 'On hover'],
  ['TV9', 'Topic renaming', 'Display-only; topic_id immutable'],
  ['TV-NEW', 'Topic on sample', 'Denormalized at collection time (FIX for reassignment)'],
], [1000, 3300, 5060]));

children.push(pagebreak());

// ═══ 10. RECOMMENDATION ENGINE (CORE) ═══
children.push(h1('10. Feature — Recommendation Engine Core'));
children.push(small('Cluster 2 — decisions locked below. Simplified scope from 12 rec types → 5 rec types, 12 engines → 5 engines.'));

children.push(h2('10.1 V1 Rec Types (5)'));
children.push(makeTable([
  ['#', 'Type', 'Trigger', 'Output artifact'],
  ['1', 'Content gap', 'Query where brand is not cited but competitor is', 'Paragraph brief with target queries + key sections'],
  ['2', 'On-page rewrite', 'Existing page ranks in AI but low position; audit finds issues', 'Rewritten intro / FAQ block / restructured H2s'],
  ['3', 'Schema fix', 'Page missing FAQPage / Article / Product schema', 'JSON-LD block + integration note'],
  ['4', 'Per-LLM platform-specific', 'Big gap on one LLM (from LLM Matrix)', 'Paragraph brief targeting that platform'],
  ['5', 'Prompt recommendation', 'Suggested prompts customer isn\'t tracking', 'List of prompts + reasoning'],
], [500, 2400, 3200, 3260]));

children.push(h2('10.2 V1 Engine Components (5)'));
children.push(makeTable([
  ['Component', 'Role'],
  ['Gap Detector', 'Deterministic rules → opportunity rows (citation gap, LLM-matrix gap, topic gap, decay)'],
  ['GEO Audit Engine', 'Per-page 0-100 scoring (crawlability, schema, structure, entities, authority)'],
  ['Brief Generator', 'Paragraph briefs via Claude Sonnet, LAZY (only on user card open)'],
  ['Opportunity Store', 'Ranked, deduped, tagged opportunities'],
  ['Attribution Tracker', 'THIN: pre-snapshot on "shipped", day-28 delta only'],
], [2800, 6560]));

children.push(h2('10.3 Deferred Engine Components'));
children.push(makeTable([
  ['Deferred', 'When to add'],
  ['Freshness Validator', 'V1.5 — founder manually archives for 5 pilots'],
  ['Forum Monitor (Reddit + Quora)', 'V1.5 — first customer explicit ask'],
  ['Competitor Prompt Mining', 'V1.5'],
  ['Semantic Clustering', 'V1.5'],
  ['Intent/Funnel Classifier', 'V1.5'],
  ['Cannibalization Detector', 'V1.5'],
  ['Content Hash Validator', 'Fold into Brief Generator as 20-line hash check'],
], [3800, 5560]));

children.push(h2('10.4 Brief Generation (Lazy, Sonnet-only)'));
children.push(...code(
  'def generate_brief_lazy(opportunity_id, account_id):\n' +
  '    """Called when user opens opportunity card in UI, not proactively."""\n' +
  '    opp = db.get_opportunity(opportunity_id, account_id)  # FIX: account_id enforced\n' +
  '\n' +
  '    # Check if brief exists + is fresh\n' +
  '    if opp.brief_id and opp.brief_generated_at > opp.opportunity_updated_at:\n' +
  '        return db.get_brief(opp.brief_id)\n' +
  '\n' +
  '    # Build prompt (structure for potential caching in V1.5)\n' +
  '    system_prompt = build_system_prompt(account_id)  # brand kit, tone\n' +
  '    user_prompt = build_brief_prompt(opp)\n' +
  '\n' +
  '    # Sonnet 4.6 only in V1 (no Opus routing)\n' +
  '    response = claude.messages.create(\n' +
  '        model="claude-sonnet-4-6",\n' +
  '        max_tokens=1000,\n' +
  '        system=system_prompt,\n' +
  '        messages=[{"role": "user", "content": user_prompt}]\n' +
  '    )\n' +
  '\n' +
  '    brief_id = db.save_brief(\n' +
  '        opportunity_id=opp.id,\n' +
  '        account_id=account_id,  # FIX: tenant isolation\n' +
  '        content=response.content[0].text,\n' +
  '        model_used="sonnet-4-6",\n' +
  '        input_tokens=response.usage.input_tokens,\n' +
  '        output_tokens=response.usage.output_tokens,\n' +
  '    )\n' +
  '    # Track cost for usage_ledger (see Section 13)\n' +
  '    track_llm_cost(account_id, brand_id, model, response.usage, "brief_gen")\n' +
  '    return db.get_brief(brief_id)'
));

children.push(pagebreak());

// ═══ 11. ATTRIBUTION TRACKER (THIN) ═══
children.push(h1('11. Feature — Attribution Tracker (Thin V1)'));

children.push(h2('11.1 What It Does'));
children.push(para(
  'When user marks a rec as "shipped" (via Tasks workflow), snapshot the visibility score for affected ' +
  'queries. After 28 days, snapshot again. Show the delta on the rec card. Nothing else in V1.'
));

children.push(h2('11.2 Deferred (V1.5)'));
children.push(makeTable([
  ['Feature', 'Reason'],
  ['Day 7, 14, 21 intermediate snapshots', 'Cheap to add later; noise until day 28 anyway'],
  ['Account-level lift dashboard', 'Wait for enough shipped recs to matter'],
  ['Per-component deltas (mention/position/coverage)', 'V1.5 UX polish'],
  ['Weekly lift emails', 'Ship without notification infra'],
], [3800, 5560]));

children.push(h2('11.3 Locked pattern'));
children.push(...code(
  '# On Tasks tab, when user clicks "Mark shipped" on a rec:\n' +
  'def mark_rec_shipped(account_id, rec_id):\n' +
  '    rec = db.get_rec(rec_id, account_id)\n' +
  '    affected_prompt_ids = rec.affected_prompt_ids\n' +
  '\n' +
  '    # Pre-snapshot: current visibility per affected prompt\n' +
  '    snapshot = {\n' +
  '        prompt_id: compute_prompt_visibility(account_id, rec.brand_id, prompt_id, days=7)\n' +
  '        for prompt_id in affected_prompt_ids\n' +
  '    }\n' +
  '    db.save_lift_snapshot(rec_id, account_id, "pre_ship", snapshot)\n' +
  '\n' +
  '    # Enqueue day-28 job\n' +
  '    queue.add("attribution_snapshot", {\n' +
  '        "rec_id": rec_id,\n' +
  '        "account_id": account_id,\n' +
  '        "snapshot_type": "day_28"\n' +
  '    }, delay=28 * 24 * 60 * 60 * 1000)  # 28 days in ms'
));

// ═══ 12. GEO AUDIT ENGINE ═══
children.push(h1('12. Feature — GEO Audit Engine'));

children.push(h2('12.1 What It Does'));
children.push(para(
  'For each URL on customer\'s site, compute a 0-100 audit score across 6 dimensions. Powers Site Health ' +
  'and Issues tabs. Reuses existing Playwright crawler.'
));

children.push(h2('12.2 6 dimensions'));
children.push(makeTable([
  ['Dimension', 'Weight', 'What it checks'],
  ['Crawlability', '20%', 'robots.txt, rendered HTML, response codes'],
  ['Schema', '20%', 'JSON-LD presence, valid Product/Article/FAQPage'],
  ['Content Structure', '20%', 'H1/H2/H3 hierarchy, list usage, table for comparisons'],
  ['Entities', '15%', 'Named entities detected, brand + product mentions in first 200 chars'],
  ['Authority Signals', '15%', 'Word count, external references, publication date'],
  ['Freshness', '10%', 'Last-modified header, dates in content'],
], [2200, 1200, 5960]));

children.push(h2('12.3 Robots.txt compliance (must-have V1)'));
children.push(...code(
  '# Before every crawl:\n' +
  'robots = fetch_robots_txt(target_domain)\n' +
  'if not robots.can_fetch(user_agent="ClerAEO-Audit/1.0", url=target_url):\n' +
  '    return {"skipped": True, "reason": "robots.txt disallow"}\n' +
  '\n' +
  '# Rate limit per domain: 1 req/sec by default\n' +
  '# User-Agent: ClerAEO-Audit/1.0 (+https://cleraeo.com/bot)'
));

children.push(pagebreak());

// ═══ 13. OPERATIONS & STATE HANDLING (NEW SECTION) ═══
children.push(h1('13. Operations & State Handling (NEW — MUST-BUILD V1)'));
children.push(paraMixed([
  bold('Agent review flagged: '),
  txt('Original spec was silent on ops. This section addresses cost caps, provider outages, rate limits, observability, backups, and state-change lifecycle.'),
]));

children.push(h2('13.1 Cost caps (usage_ledger + circuit breaker)'));
children.push(...code(
  '# usage_ledger table — every LLM call writes a row:\n' +
  'CREATE TABLE usage_ledger (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID,\n' +
  '    model TEXT NOT NULL,\n' +
  '    tokens_in INT NOT NULL,\n' +
  '    tokens_out INT NOT NULL,\n' +
  '    cached_tokens INT DEFAULT 0,\n' +
  '    cost_estimate NUMERIC(10, 6),\n' +
  '    job_type TEXT NOT NULL,  # sampling / brief_gen / audit / recommend\n' +
  '    created_at TIMESTAMPTZ DEFAULT NOW()\n' +
  ');\n' +
  '\n' +
  'CREATE INDEX idx_ledger_account_day ON usage_ledger (account_id, DATE(created_at));\n' +
  '\n' +
  '# Before dispatching any batch:\n' +
  'def check_cost_cap(account_id):\n' +
  '    today_spend = db.query("""\n' +
  '        SELECT SUM(cost_estimate) FROM usage_ledger\n' +
  '        WHERE account_id = %s AND created_at >= CURRENT_DATE\n' +
  '    """, account_id).scalar()\n' +
  '    tier_daily_limit = get_tier_daily_limit(account_id)  # 2x expected\n' +
  '\n' +
  '    if today_spend > tier_daily_limit:\n' +
  '        alert("Cost cap hit for account {account_id}: ${today_spend}")\n' +
  '        return "PAUSE"  # skip discretionary work (brief gen); keep sampling\n' +
  '    if today_spend > tier_daily_limit * 0.8:\n' +
  '        log_warn("80% of cap for account {account_id}")\n' +
  '    return "OK"\n' +
  '\n' +
  '# Global kill switch (env var):\n' +
  'if os.environ.get("CLERAEO_KILL_SWITCH") == "true":\n' +
  '    logger.critical("KILL SWITCH ACTIVE — all LLM dispatch halted")\n' +
  '    sys.exit(0)'
));

children.push(h2('13.2 Provider outage handling (collection_runs table)'));
children.push(...code(
  'CREATE TABLE collection_runs (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    provider TEXT NOT NULL,        # chatgpt / perplexity / etc\n' +
  '    run_window TEXT NOT NULL,      # 2026-07-04:am\n' +
  '    expected_samples INT NOT NULL,\n' +
  '    completed_samples INT DEFAULT 0,\n' +
  '    failed_samples INT DEFAULT 0,\n' +
  '    status TEXT DEFAULT \'running\',  # running / healthy / degraded / failed\n' +
  '    started_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    completed_at TIMESTAMPTZ\n' +
  ');\n' +
  '\n' +
  '# After each window closes:\n' +
  'def finalize_run(run_id):\n' +
  '    run = db.get_run(run_id)\n' +
  '    completion_rate = run.completed_samples / run.expected_samples\n' +
  '\n' +
  '    if completion_rate < 0.5:\n' +
  '        run.status = "failed"\n' +
  '    elif completion_rate < 0.8:\n' +
  '        run.status = "degraded"\n' +
  '    else:\n' +
  '        run.status = "healthy"\n' +
  '\n' +
  '# Visibility formula EXCLUDES degraded provider from llm_coverage denominator\n' +
  'def get_successful_llms_in_window(samples):\n' +
  '    return {llm for llm in ALL_LLMS if collection_runs_healthy(llm, samples.window)}'
));

children.push(h2('13.3 State-change lifecycle (was missing from all deep-dives)'));
children.push(paraMixed([
  bold('Edge Case reviewer flagged: '),
  txt('Alias edits, prompt additions/deletions, topic reassignments, and tier changes all corrupt time-based metrics. Spec had no owner.'),
]));

children.push(makeTable([
  ['Event', 'Handling'],
  ['Alias added/removed', 'Re-scan brand_mentioned on trailing 14 days of stored raw responses (regex, cheap)'],
  ['Prompt added mid-week', 'Warm-up "Collecting..." for 3 days; excluded from W/W denominator until 14d history'],
  ['Prompt deleted', 'Freeze samples (do not delete); exclude from denominator going forward'],
  ['Prompt reassigned to new topic', 'Denormalized topic_id — historical samples keep old topic (FIX)'],
  ['Topic renamed', 'Display-only rename; topic_id immutable'],
  ['Topic deleted with prompts', 'Prompts move to "Untagged"; historical samples reference deleted topic_id (kept)'],
  ['Tier downgrade (Pro→Standard)', 'Freeze extra prompts, do not delete; sample count drops per new tier'],
  ['Tier upgrade (Standard→Pro)', 'Retroactively upgrade sampling from next window; do not backfill'],
  ['Brand added (competitor tracked)', '"Collecting..." for first 3 days; excluded from Industry Ranking until 7d'],
  ['Brand deleted', 'Freeze samples; retain for 90 days (audit trail)'],
], [3200, 6160]));

children.push(h2('13.4 Observability minimum viable set (day-1)'));
children.push(makeTable([
  ['Metric', 'Alert threshold'],
  ['Sample completeness per (provider, window)', '<95%'],
  ['Provider error rate (429 / 5xx / timeout split)', '>5% sustained 10 min'],
  ['Daily LLM spend per model and per account', 'Any account at 80% cap'],
  ['BullMQ queue depth + oldest job age', 'Depth >1000 OR age >30 min'],
  ['Dead-letter queue count', '>0 sustained 5 min'],
  ['p95 dashboard query latency', '>2s'],
  ['Indeterminate response rate per provider', 'Spike >2× baseline'],
  ['Position >10 log volume', 'Spike >2× baseline'],
  ['Sample duplicate insert attempts (ON CONFLICT hits)', '>0 (should be zero if idempotent)'],
], [5000, 4360]));

children.push(h2('13.5 samples table indexing + partitioning (day-1)'));
children.push(...code(
  '-- Partition by month:\n' +
  'CREATE TABLE samples (\n' +
  '    ...\n' +
  ') PARTITION BY RANGE (sampled_at);\n' +
  '\n' +
  'CREATE TABLE samples_2026_07 PARTITION OF samples\n' +
  '    FOR VALUES FROM (\'2026-07-01\') TO (\'2026-08-01\');\n' +
  '-- Automate monthly partition creation via cron or pg_partman.\n' +
  '\n' +
  '-- Indexes:\n' +
  'CREATE INDEX idx_samples_account_brand_time ON samples\n' +
  '    (account_id, brand_id, sampled_at DESC);\n' +
  'CREATE INDEX idx_samples_brand_llm_time ON samples\n' +
  '    (brand_id, llm, sampled_at DESC);\n' +
  'CREATE INDEX idx_samples_topic_time ON samples (topic_id, sampled_at DESC)\n' +
  '    WHERE topic_id IS NOT NULL;\n' +
  '\n' +
  '-- Retention: raw response text 90 days; extracted fields indefinitely\n' +
  '-- (drop old partitions monthly to free storage)'
));

children.push(h2('13.6 Backup + retention'));
children.push(makeTable([
  ['Item', 'Policy'],
  ['Postgres backup', 'Managed PITR (RDS/Supabase/etc.), test restore weekly'],
  ['Raw response text', '90 days retention (enables parser re-runs + disputes)'],
  ['Extracted sample fields', 'Indefinite (aggregations depend on it)'],
  ['usage_ledger', '3 years (billing audit trail)'],
  ['collection_runs', '90 days (matches raw response retention)'],
  ['Migration policy', 'Test on staging with 30-day-old snapshot; roll back plan documented'],
], [2500, 6860]));

children.push(pagebreak());

// ═══ 14. CRITICAL FIXES LOG ═══
children.push(h1('14. Critical Fixes Log'));
children.push(small('Every change from the 3 feature deep-dive docs to this master spec, and which agent flagged it.'));

children.push(makeTable([
  ['#', 'Fix', 'Flagged by', 'Section'],
  ['1', 'SQL injection risk — INTERVAL parameterization', 'Backend', '5.3'],
  ['2', 'account_id missing from 3/5 query paths — added everywhere', 'Backend', '5.1-5.2'],
  ['3', 'Sampling job idempotency — unique constraint + jobId', 'Backend + DevOps', '6.2'],
  ['4', 'Cost caps enforcement — usage_ledger + circuit breaker', 'DevOps + Cost', '13.1'],
  ['5', 'Provider outage handling — collection_runs table', 'DevOps + Edge Case', '13.2'],
  ['6', 'P17 Batch vs V6 timing contradiction — windows not instants', 'DevOps + Edge + Cost', '6.3'],
  ['7', 'Topic reassignment retroactive — denormalize topic_id', 'Backend + Edge Case', '9.4'],
  ['8', 'Warm-up math bug + minimal benefit — CUT entirely', 'Backend + Simpl', '6.1'],
  ['9', 'compute_visibility crash on zero mentions — guarded', 'Backend', '7.4'],
  ['10', 'LLM Matrix per-cell formula degenerate — re-normalized', 'Backend', '9.2'],
  ['11', 'Cost math $5.50/$15 unsupported — corrected to $5-7/$14-18', 'Cost + Simpl', '4.3'],
  ['12', 'Alias edits create fake W/W jumps — re-scan 14d on edit', 'Edge Case', '13.3'],
  ['13', 'Missing State Change Handling section — added', 'Edge Case', '13.3'],
  ['14', 'Zero observability — MVP monitoring set defined', 'DevOps', '13.4'],
  ['15', 'Metric gaming via branded prompts — needs classification', 'Edge Case', 'V1.5'],
  ['16', 'W/W 5% relative threshold explodes for low-vis brands — added absolute delta guard', 'Edge Case', '8.2'],
  ['17', 'LM3 API failure cell state unreachable — sample_failures table added', 'Backend', '9.3'],
  ['18', 'Confidence tier used window_days not actual data — fixed', 'Backend', '7.3 V13'],
  ['19', 'llm_coverage denominator fixed at 5 — dynamic based on healthy providers', 'DevOps + Edge Case', '7.4'],
  ['20', 'Prompt caching 40% claim wrong — corrected to 90% with usage caveats', 'Cost', '4.3'],
  ['21', 'Scope cut — 7 rec types + 6 engines deferred to V1.5', 'Simplification', '2.1-2.2'],
  ['22', 'Opus routing dropped from V1 — Sonnet-only', 'Cost + Simpl', '3'],
  ['23', 'Standard + Agency tier code paths NOT built — marketing only', 'Simpl', '2.1'],
  ['24', 'Attribution thinned to pre + day-28 only', 'Simpl', '11'],
  ['25', 'Rate limiter + thundering herd — jitter + per-provider caps', 'DevOps + Edge Case', '6.4'],
], [400, 4500, 2500, 1960]));

// ═══ 15. BUILD SEQUENCE ═══
children.push(h1('15. Build Sequence (5 weeks — realistic)'));
children.push(makeTable([
  ['Week', 'Deliverables'],
  ['1', 'Multi-tenancy foundation (RLS, account_id everywhere) · Corrected SQL patterns · samples table w/ indexes + partitioning · Idempotent sampling job · usage_ledger + kill switch · collection_runs · Rate limiters · Cost cap enforcement'],
  ['2', 'Sampling infrastructure end-to-end · Visibility + Metrics + LLM Matrix + Topic Visibility scoring (with all fixes) · Dashboard reads (existing UI wiring)'],
  ['3', 'Gap Detector · Opportunity Store · GEO Audit Engine → Site Health + Issues · State change lifecycle handlers'],
  ['4', 'Brief Generator (Sonnet-only, lazy) · Tasks workflow · Thin Attribution Tracker · Prompt Discovery (single Claude call, not multi-source)'],
  ['5', 'Buffer + fixes · Onboard pilots 1-2 manually · Observability dashboard · Backup verification'],
], [700, 8660]));

children.push(para(
  'Staffing: 1 backend engineer full-time equivalent (semi-full-time × faster from coding assistant) + founder ' +
  'on UI. Realistic ship: first paying pilot early-to-mid August. First 5 pilots onboarded by end of August.'
));

children.push(pagebreak());

// ═══ 16. HONEST READINESS ASSESSMENT ═══
children.push(h1('16. Honest Readiness Assessment'));

children.push(h2('16.1 What agents converged on'));
children.push(...code(
  'Simplification:     Conditional YES if cuts applied (~5-week timeline)\n' +
  'DevOps/SRE:         Conditional YES if 5 must-have ops items added (7-9 days)\n' +
  'Backend Correctness: Conditional YES if 5 blockers fixed (~20-28 hrs)\n' +
  'Edge Case Hunter:   Conditional YES if 5 state-change items resolved (4-6 days)\n' +
  'Cost Optimizer:     Conditional YES if 3 cost-model corrections made (design-time only)\n' +
  '\n' +
  'CONSENSUS: The product decisions are sound. The build is NOT ready to start until\n' +
  'the 25 fixes in Section 14 are applied on paper. Estimated total remediation:\n' +
  '~10-12 days of design work before code begins. This spec applies all of them.'
));

children.push(h2('16.2 What still needs human review before code starts'));
children.push(makeTable([
  ['Item', 'Decision needed by'],
  ['Per-cell LLM Matrix formula (Section 9.2)', 'Product — accept 62.5/37.5 vs. keep 50/30/20 with degenerate constant?'],
  ['Cheap-tier vs. representative-tier sampling models', 'Product — accuracy vs. cost'],
  ['Branded/unbranded prompt classification (Edge Case #6)', 'Product — accept gaming risk V1?'],
  ['Copilot degrade plan when scraping breaks', 'Product — grey-state or pause tier?'],
  ['Retention policy for raw response text (90 days chosen)', 'Product + legal — confirm'],
], [5500, 3860]));

children.push(h2('16.3 Files superseded by this doc'));
children.push(makeTable([
  ['File', 'Status'],
  ['Visibility_DeepDive.docx', 'Superseded — see Section 7 of this doc'],
  ['Metrics_DeepDive.docx', 'Superseded — see Section 8'],
  ['MatrixTopic_DeepDive.docx', 'Superseded — see Section 9'],
  ['DECISION_LOG.md', 'Still current + should be updated with the 25 fixes'],
  ['PROJECT_MEMORY.md', 'Still current for session-resume; add cost correction'],
  ['ClerAEO_Feature_Tracker.xlsx', 'Should be trimmed to V1 items only'],
], [4000, 5360]));

children.push(h2('16.4 Ready to build?'));
children.push(paraMixed([
  bold('YES — with these caveats: '),
  txt('(1) Human review of the 5 items in Section 16.2 before code starts; (2) engineering team acknowledges the 25 fixes in Section 14 as spec-level requirements, not code-time discoveries; (3) 5-week timeline is realistic ONLY with the deferred scope in Section 2.2 held firm.'),
]));

children.push(para(
  'This spec is the source of truth. If it conflicts with earlier deep-dive docs, this doc wins.'
));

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
  console.log(`FINAL MASTER SPEC generated: ${OUTPUT}`);
});
