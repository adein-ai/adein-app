// ClerAEO Recommendation Engine — V1 Engineering Spec (DOCX)
const path = require('path');
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, LevelFormat, HeadingLevel, BorderStyle, WidthType,
  ShadingType, PageBreak, VerticalAlign, ImageRun,
} = require('docx');
const fs = require('fs');

const DIAGRAM_PATH = '/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/workflow_diagram.png';

const OUTPUT = '/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/ClerAEO_V1_EngineeringSpec.docx';

// ───── Helpers ─────────────────────────────────────────────────────────────
const border = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const headerBorder = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const headerCellBorders = { top: border, bottom: headerBorder, left: border, right: border };

const CONTENT_WIDTH = 9360; // US Letter, 1" margins

function txt(text, opts = {}) {
  return new TextRun({ text, font: 'Arial', size: 20, ...opts });
}
function bold(text) {
  return txt(text, { bold: true });
}
function para(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    children: [typeof text === 'string' ? txt(text) : text],
    ...opts,
  });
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
function small(text) {
  return new Paragraph({
    spacing: { after: 100 },
    children: [new TextRun({ text, font: 'Arial', size: 17, color: '666666', italics: true })],
  });
}

function cell(text, width, isHeader = false, firstCol = false) {
  return new TableCell({
    borders: isHeader ? headerCellBorders : cellBorders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    shading: isHeader ? undefined : { fill: 'FFFFFF', type: ShadingType.CLEAR },
    children: [new Paragraph({
      children: [new TextRun({
        text: String(text),
        font: 'Arial',
        size: 17,
        bold: isHeader || firstCol,
      })],
    })],
  });
}

function makeTable(data, widths) {
  if (widths.reduce((a, b) => a + b, 0) !== CONTENT_WIDTH) {
    const sum = widths.reduce((a, b) => a + b, 0);
    widths = widths.map(w => Math.round(w * CONTENT_WIDTH / sum));
    // Adjust last to ensure exact sum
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

function rule() {
  return new Paragraph({
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC', space: 1 } },
    spacing: { before: 200, after: 100 },
    children: [new TextRun({ text: '' })],
  });
}

// ───── Build Content ────────────────────────────────────────────────────────
const children = [];

// Title
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'ClerAEO Recommendation Engine', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 240 },
  children: [new TextRun({
    text: 'V1 Engineering Specification — Internal Document',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. Overview
children.push(h1('1. Overview'));
children.push(new Paragraph({
  spacing: { after: 80 },
  children: [
    txt('Recommendation engine built on top of the existing ClerAEO dashboard. Surfaces ranked opportunities, paragraph-level briefs, per-page audit scores, and attribution data. Plugs into existing dashboard sections ('),
    bold('Opportunities, Articles, Site Health, Issues, Tasks, Prompt Research'),
    txt(') — no net-new UI surfaces required for V1.'),
  ],
}));
children.push(new Paragraph({
  spacing: { after: 80 },
  children: [
    bold('ICP: '), txt('D2C agencies managing multiple brands. '),
    bold('Refresh rate: '), txt('daily. '),
    bold('Brief format: '), txt('paragraph-length suggestions, ~7 per brand per week. '),
    bold('Build window: '), txt('4–5 weeks.'),
  ],
}));

// 2. Tech Stack
children.push(h1('2. Tech Stack'));
children.push(makeTable([
  ['Layer', 'Choice', 'Status'],
  ['Frontend', 'Next.js + React + TypeScript + Tailwind', 'Existing'],
  ['API backend', 'Node.js + TypeScript', 'Existing'],
  ['Recommender service', 'Python + FastAPI (new microservice)', 'New'],
  ['Primary DB', 'PostgreSQL + pgvector extension', 'Existing + extension'],
  ['Job orchestration', 'BullMQ (Redis-backed)', 'New'],
  ['Cache + queue', 'Redis', 'Existing'],
  ['Crawler / renderer', 'Playwright (headless Chromium)', 'Existing — reuse'],
  ['LLM router', 'Claude Sonnet 4.6 (default) → Opus 4.8 (hard briefs only)', 'New'],
  ['Embeddings', 'OpenAI text-embedding-3-small', 'New'],
  ['Analytics', 'Postgres materialized views (V1) → ClickHouse later', 'Existing'],
  ['Observability', 'OpenTelemetry + Sentry', 'Existing'],
], [2100, 5300, 1960]));

// 3. Workflow
children.push(h1('3. Workflow'));
children.push(small('End-to-end flow from customer onboarding through nightly engine run, on-demand actions, and attribution. Component names map to Section 4.2 (Engine Components).'));

// Workflow diagram
children.push(new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { before: 120, after: 120 },
  children: [new ImageRun({
    type: 'png',
    data: fs.readFileSync(DIAGRAM_PATH),
    transformation: { width: 500, height: 636 },
    altText: {
      title: 'ClerAEO Recommendation Engine Workflow',
      description: 'End-to-end flow: dashboard data feeds the recommendation service (gap detector, GEO audit, forum monitor) into the opportunity store, brief generator, freshness validator, and prompt discovery. Output routes to six dashboard surfaces. Attribution tracker captures shipped-rec lift over 4 weeks and feeds back into the loop.',
      name: 'workflow_diagram',
    },
  })],
}));
children.push(small('Figure 1. End-to-end recommendation engine workflow.'));

children.push(h2('3.1 Onboarding (one-time per account)'));
children.push(makeTable([
  ['Step', 'Action', 'Component / Source'],
  ['1', 'Customer adds 3–5 seed topics + brand name + competitor list', 'Manual input'],
  ['2', 'Engine generates 100+ candidate prompts', 'Autocomplete, PAA, Reddit, Quora, Claude expansion'],
  ['3', 'Score each candidate: intent, funnel stage, estimated volume band', 'Intent / Funnel Classifier'],
  ['4', 'Reverse-mine queries from competitor citations', 'Competitor Prompt Mining'],
  ['5', 'Semantic clustering + dedup', 'Semantic Clustering'],
  ['6', 'Top 20 candidates surfaced; customer picks ~10 to track', 'UI — Prompt Research tab'],
  ['7', 'Customer connects Google Search Console (optional)', 'Customer action'],
  ['8', 'Customer uploads brand kit / tone guide (optional)', 'Customer action'],
  ['9', 'First nightly engine run scheduled', 'Scheduler'],
], [600, 5460, 3300]));

children.push(h2('3.2 Daily Engine Run (per brand, automated)'));
children.push(makeTable([
  ['Phase', 'Action', 'Component'],
  ['A. Data refresh', 'Pull latest visibility, citations, LLM matrix from dashboard', 'Existing dashboard'],
  ['B. Crawl', 'Customer site (sampled pages) + competitor cited URLs', 'Crawler (reused)'],
  ['C. Forum scan', 'Reddit + Quora threads for tracked topics', 'Forum Monitor'],
  ['D. Gap detection', 'Citation gaps, LLM-matrix gaps, topic gaps, W/W decay, entity gaps', 'Gap Detector'],
  ['E. Audit', '6-dimension scoring on sampled pages (0–100)', 'GEO Audit Engine'],
  ['F. Cannibalization', 'Site-crawl overlap analysis — flag competing internal pages', 'Cannibalization Detector'],
  ['G. Opportunity storage', 'Dedupe, rank, tag (type, platform, intent, funnel)', 'Opportunity Store'],
  ['H. Freshness check', 'Re-validate existing opportunities; auto-archive resolved', 'Freshness Validator'],
  ['I. Prompt discovery', 'Win-adjacent, competitor mining, negative recs, intent balance', 'Prompt Discovery Engine'],
  ['J. Output routing', 'Push results to dashboard surfaces (Opportunities, Site Health, Issues, Prompt Research)', 'API layer'],
], [1700, 5260, 2400]));

children.push(h2('3.3 On-Demand Actions (user-triggered)'));
children.push(makeTable([
  ['Trigger', 'Action', 'Component'],
  ['User opens opportunity card', 'Lazy generation of paragraph brief (Claude routing, brand kit, competitor scrape)', 'Brief Generator'],
  ['User marks rec "shipped"', 'Pre-snapshot of visibility on affected queries', 'Attribution Tracker'],
  ['User clicks "Run now"', 'Trigger on-demand engine run (skips scheduler)', 'Full pipeline'],
  ['User accepts rec', 'Move to Tasks; status workflow begins', 'UI — Tasks tab'],
  ['User rejects rec', 'Capture reason; archive; feed to V2 ML training data', 'Feedback loop'],
  ['User adds new competitor', 'Trigger competitor scrape + re-run prompt mining', 'Crawler + Competitor Prompt Mining'],
], [2700, 4660, 2000]));

children.push(h2('3.4 Attribution Loop (per shipped rec)'));
children.push(makeTable([
  ['Step', 'When', 'Action'],
  ['1', 'Day 0 (rec marked shipped)', 'Pre-snapshot: capture visibility per affected query'],
  ['2', 'Day +7', 'Post-snapshot week 1; compute delta'],
  ['3', 'Day +14', 'Post-snapshot week 2; compute delta'],
  ['4', 'Day +21', 'Post-snapshot week 3; compute delta'],
  ['5', 'Day +28', 'Final post-snapshot; compute lift; display on rec card'],
  ['6', 'Ongoing', 'Aggregate lift across all shipped recs into account-level dashboard'],
], [600, 2400, 6360]));

children.push(h2('3.5 Output Routing Summary'));
children.push(makeTable([
  ['Engine output', 'Lands in dashboard surface'],
  ['Ranked opportunities (all types)', 'Actions → Opportunities'],
  ['Paragraph briefs (lazy-generated)', 'Actions → Articles'],
  ['Per-page audit score (0–100)', 'On-Page → Site Health'],
  ['Page-level issues from audit', 'On-Page → Issues'],
  ['Prompt recommendations + negative recs', 'Prompts → Prompt Research'],
  ['Accepted recs (in-progress + shipped)', 'Tasks'],
], [4860, 4500]));

children.push(new Paragraph({ children: [new PageBreak()] }));

// 4. Feature Catalog
children.push(h1('4. Feature Catalog'));
children.push(small('Every feature carries a tag. V1 = ship in 4–5 week build window. V1.5 = ship 4–6 weeks after V1 launch. V2 = parked.'));

children.push(h2('4.1 Recommendation Types'));
children.push(small('Cost column shows marginal LLM cost per brand per month (daily refresh, after optimization). Multiple rec types share underlying engines — see 4.2 for engine-level totals.'));
children.push(makeTable([
  ['Type', 'Output', '$/brand/mo', 'Tag'],
  ['Content gap', 'Paragraph brief: "Write article on X" + key sections', '$0.05', 'V1'],
  ['On-page rewrite', 'Paragraph brief: rewritten intro / FAQ / H2s', '$0.03', 'V1'],
  ['Schema fix', 'JSON-LD block + 1-line integration note', '$0.01', 'V1'],
  ['Freshness / decay', 'Paragraph brief: refresh spots on stale page', '$0.03', 'V1'],
  ['Per-LLM platform-specific', 'Paragraph brief targeting specific engine (Copilot, etc.)', '$0.05', 'V1'],
  ['Prompt recommendation', 'List of suggested prompts to add to tracking', '$0.18', 'V1'],
  ['Negative prompt rec', 'List of tracked prompts to drop (underperforming)', '$0.02', 'V1'],
  ['Reddit / Quora engage', 'Thread URL + suggested comment angle (paragraph)', '$0.90', 'V1'],
  ['Cannibalization fix', 'Two URLs flagged + consolidation guidance', '$0.03', 'V1'],
  ['Competitor prompt mining', "Queries competitor wins that customer doesn't track", '$0.50', 'V1'],
  ['Win-adjacent expansion', 'Queries adjacent to ones customer already wins', '$0.05', 'V1'],
  ['Intent / funnel balance', 'Flag when tracked prompts skew branded BOFU', '$0.03', 'V1'],
  ['Entity gap', "Entities competitor covers that customer doesn't", '$0.10', 'V1.5'],
  ['Brand perception shift', 'Suggested narrative shift based on LLM descriptions', '—', 'V2'],
  ['Journalist pitch', 'Reporter name + outlet + pitch angle', '—', 'V2'],
  ['Seasonality timing', 'Surface seasonal prompts at the right month', '—', 'V2'],
  ['Real-time trending', 'Daily news / social scan for emerging queries', '—', 'V2'],
], [2400, 4700, 1300, 960]));

children.push(h2('4.2 Engine Components'));
children.push(small('Cost column shows recurring LLM + compute cost per brand per month (daily refresh, after optimization: prompt caching, batch API, Haiku for simple tasks, shared crawls, lazy generation).'));
children.push(makeTable([
  ['Component', 'Role', '$/brand/mo', 'Tag'],
  ['Gap Detector', 'Deterministic rules → opportunity rows', '$0.00', 'V1'],
  ['GEO Audit Engine', 'Per-page 0–100 scoring (6 dimensions)', '$0.50', 'V1'],
  ['Brief Generator', 'Paragraph briefs via Claude (Sonnet → Opus routing)', '$0.12', 'V1'],
  ['Freshness Validator', 'Nightly re-check; auto-archive resolved', '$0.03', 'V1'],
  ['Attribution Tracker', 'Pre/post-ship visibility snapshots', '$0.00', 'V1'],
  ['Forum Monitor', 'Reddit + Quora scrape and analysis', '$0.90', 'V1'],
  ['Prompt Discovery Engine', 'Onboarding + ongoing prompt recs', '$0.18', 'V1'],
  ['Competitor Prompt Mining', 'Reverse-extract queries from competitor citations', '$0.50', 'V1'],
  ['Semantic Clustering', 'Embeddings-based prompt + entity dedup', '$0.03', 'V1'],
  ['Intent / Funnel Classifier', 'LLM-tagged on every prompt (cached)', '$0.03', 'V1'],
  ['Cannibalization Detector', 'Site-crawl overlap analysis', '$0.03', 'V1'],
  ['Content Hash Validator', 'Anti-hallucination guard for competitor refs', '$0.00', 'V1'],
  ['V1 Recommender Subtotal', 'Sum of V1 components above', '$2.32', 'V1'],
  ['YouTube Monitor', 'Video citation analysis', '—', 'V2'],
  ['Agentic Executor', 'Auto-publish briefs to CMS', '—', 'V2'],
  ['ML Ranker', 'Replaces hand-tuned scoring with trained model', '—', 'V2'],
], [2600, 4500, 1300, 960]));

children.push(new Paragraph({ children: [new PageBreak()] }));

// 5. UI Surface Mapping
children.push(h1('5. UI Surface Mapping'));
children.push(para('All V1 surfaces already exist as shells in the dashboard. Recommendation engine populates them — no new top-level nav items required.'));
children.push(makeTable([
  ['Existing Surface', 'Populated by', 'Tag'],
  ['Actions → Opportunities', 'Ranked opportunity feed (all rec types)', 'V1'],
  ['Actions → Articles', 'Paragraph briefs (~7/brand/week)', 'V1'],
  ['On-Page → Site Health', 'Per-page GEO Audit scores', 'V1'],
  ['On-Page → Issues', 'Page-level fix list from audit', 'V1'],
  ['Prompts → Prompt Research', 'Prompt recommendations + negative recs', 'V1'],
  ['Tasks', 'Accepted recs + status workflow', 'V1'],
  ['Agent', 'Agentic auto-execution', 'V2'],
], [3200, 5200, 960]));

// 6. Data Sources
children.push(h1('6. Data Sources'));
children.push(small('Cost shown per brand per month at small scale. "Internal" = already in stack, no marginal cost.'));
children.push(makeTable([
  ['Source', '$/brand/mo', 'Tag'],
  ['Existing dashboard data (visibility, citations, LLM matrix)', 'Internal', 'V1'],
  ['Customer site crawl (existing crawler)', 'Internal', 'V1'],
  ['Competitor scrapes (cited URLs)', 'Internal', 'V1'],
  ['Google Autocomplete API', '$0.00', 'V1'],
  ['People Also Ask (SERP scrape)', '$0.00', 'V1'],
  ['Reddit + Quora question mining', '$0.00', 'V1'],
  ['Google Trends API', '$0.00', 'V1'],
  ['Wikipedia pageviews API', '$0.00', 'V1'],
  ['Customer Google Search Console (optional connection)', '$0.00', 'V1'],
  ['Claude API (Sonnet 4.6 + Opus 4.8 routed)', '~$2.20', 'V1'],
  ['OpenAI embeddings (text-embedding-3-small)', '$0.05', 'V1'],
  ['Existing dashboard LLM cost (5 engines × prompts × daily)', '~$10.00', 'V1'],
  ['Infra (hosting, DB, bandwidth)', '$0.50', 'V1'],
  ['DataForSEO API (verified search volume)', '~$0.50', 'V1.5'],
  ['YouTube Data API', 'Free w/ quota', 'V2'],
  ['Ahrefs / SEMrush API', '$5.00+', 'V2'],
], [5800, 2600, 960]));

// 7. Data Model Additions
children.push(h1('7. Data Model Additions'));
children.push(new Paragraph({
  spacing: { after: 80 },
  children: [
    txt('New tables added to existing Postgres schema. All tables include '),
    bold('account_id'),
    txt(' (workspace isolation) and '),
    bold('brand_id'),
    txt(' (per-brand isolation for agency accounts).'),
  ],
}));
children.push(makeTable([
  ['Table', 'Purpose'],
  ['geo_audits', 'Per-page audit results, weekly refresh, score by dimension + total'],
  ['opportunities', 'Ranked opportunity rows — type, affected queries, impact score, status'],
  ['recommendations', 'Brief + artifact per opportunity, model used, content hash for staleness'],
  ['rec_lift_snapshots', 'Attribution: pre-ship and post-ship visibility per affected query'],
  ['rec_feedback', 'Accept / reject / notes — feeds V2 ML ranker training data'],
  ['forum_threads', 'Reddit + Quora threads scanned, mentions detected, scored'],
  ['tracked_prompts', 'Extends existing — adds intent, funnel_stage, cluster_id, status'],
  ['prompt_recommendations', 'Suggested prompts to add, with source + reasoning'],
], [2700, 6660]));

children.push(new Paragraph({ children: [new PageBreak()] }));

// 8. Build Sequence
children.push(h1('8. Build Sequence (4–5 weeks)'));
children.push(small('Staffing: 1 backend engineer (Python) + 0.5 frontend engineer.'));
children.push(makeTable([
  ['Wk', 'Deliverable', 'Surfaces filled'],
  ['1', 'Python recommender skeleton • Gap Detector (citation / LLM-matrix / topic / decay) • Opportunity Store • Intent + Funnel Classifier • Semantic Clustering', 'Opportunities (first ranked list)'],
  ['2', 'GEO Audit Engine (6-dim scorer, reuses crawler) • Cannibalization Detector • Brand Kit upload • Confidence scoring • Error handling + cost caps', 'Site Health, Issues'],
  ['3', 'Brief Generator (Sonnet → Opus routing, paragraph format) • Content Hash Validator • Brief delivery to Articles tab', 'Articles'],
  ['4', 'Forum Monitor (Reddit + Quora) • Prompt Discovery Engine • Competitor Prompt Mining • Win-adjacent • Negative recs', 'Prompt Research'],
  ['5', 'Attribution Tracker • Freshness Validator • Conflict resolver • Bulk actions • Email digest • Onboarding flow polish • Empty states', 'Tasks + full integration'],
], [600, 5860, 2900]));

// 9. Pricing Tiers
children.push(h1('9. Pricing Tiers'));
children.push(makeTable([
  ['Tier', 'Price/mo', 'Brands', 'Prompts/brand', 'Recommender'],
  ['Standard', '$29', '1', '15', 'No'],
  ['Pro', '$59', '1', '30', 'Yes'],
  ['Studio', '$149', '5', '30', 'Yes'],
  ['Agency', '$299', '10', '30', 'Yes'],
  ['Enterprise', 'Custom', '20+', 'Custom', 'Yes + SLA'],
], [1800, 1700, 1300, 1860, 2700]));
children.push(small('Refresh rate: daily across all tiers.'));
children.push(small('LLM engines tracked: 5 (ChatGPT, Perplexity, Gemini, Claude, Copilot) — bundled, no add-ons.'));

// 10. Unit Economics
children.push(h1('10. Unit Economics (per brand)'));
children.push(small('Cost savings applied throughout: Claude prompt caching, batch API, Haiku for simple tasks, shared competitor crawls, lazy brief generation, cached LLM responses, inactive-prompt skip logic.'));

children.push(h2('10.1 Cost Breakdown — Standard (Dashboard only, no recommender)'));
children.push(makeTable([
  ['Item', '$/brand/mo'],
  ['Dashboard LLM cost (15 prompts × 5 engines × daily)', '$5.00'],
  ['Infra (hosting, DB, bandwidth)', '$0.50'],
  ['Subtotal cost', '$5.50'],
  ['Revenue (Standard $29)', '$29.00'],
  ['Margin', '$23.50 (81%)'],
], [7060, 2300]));

children.push(h2('10.2 Cost Breakdown — Pro (Dashboard + Recommender)'));
children.push(makeTable([
  ['Item', '$/brand/mo'],
  ['Dashboard LLM cost (30 prompts × 5 engines × daily)', '$10.00'],
  ['Recommender — Claude API (Sonnet + Opus routed)', '$2.20'],
  ['Recommender — OpenAI embeddings', '$0.05'],
  ['Forum Monitor (Reddit + Quora)', '$0.90'],
  ['GEO Audit Engine', '$0.50'],
  ['Competitor Prompt Mining', '$0.50'],
  ['Other components (Gap, Brief, Discovery, etc.)', '$0.42'],
  ['Infra (hosting, DB, bandwidth)', '$0.50'],
  ['Subtotal cost', '$15.07'],
  ['Revenue (Pro $59)', '$59.00'],
  ['Margin', '$43.93 (74%)'],
], [7060, 2300]));

children.push(h2('10.3 Tier Summary (per brand)'));
children.push(makeTable([
  ['Tier', 'Revenue', 'Cost / brand', 'Margin / brand', 'Margin %'],
  ['Standard (1 brand)', '$29', '$5.50', '$23.50', '81%'],
  ['Pro (1 brand)', '$59', '$15.00', '$44.00', '75%'],
  ['Studio (5 brands)', '$149', '$75.00', '$74.00', '50%'],
  ['Agency (10 brands)', '$299', '$150.00', '$149.00', '50%'],
], [2660, 1700, 1700, 1700, 1600]));
children.push(small('Multi-brand tiers (Studio, Agency) include shared crawl + dedup savings — per-brand cost drops slightly as competitor scrapes are reused across brands tracking same competitors.'));

// 11. Locked Decisions
children.push(h1('11. Locked Decisions'));
children.push(makeTable([
  ['#', 'Decision', 'Choice'],
  ['1', 'Refresh rate', 'Daily'],
  ['2', 'Brief format', 'Paragraph (~300–500 tokens), not full content'],
  ['3', 'Brief volume', '~7 per brand per week'],
  ['4', 'Brief generation strategy', 'Lazy — generated when user opens opportunity'],
  ['5', 'LLM router', 'Claude Sonnet 4.6 default; Opus 4.8 for hard briefs only'],
  ['6', 'Cost optimization', 'Prompt caching, batch API, Haiku for simple tasks'],
  ['7', 'Vertical templates', 'Blank at V1; customized live for first 5 clients'],
  ['8', 'Search-volume API', 'Free signals only at V1; DataForSEO at V1.5'],
  ['9', 'Multi-tenancy', 'account_id + brand_id on all new tables'],
  ['10', 'Job orchestration', 'BullMQ for V1 (simpler than Temporal at this scale)'],
  ['11', 'Onboarding prompt count', 'Customer adds 10 manually; engine suggests more'],
  ['12', 'GSC connection', 'Optional onboarding step; not required'],
], [600, 3700, 5060]));

children.push(new Paragraph({ children: [new PageBreak()] }));

// 12. Critical Engineering Requirements
children.push(h1('12. Critical Engineering Requirements'));
children.push(small('Non-negotiable before V1 ships. Each must have a clear owner and test plan.'));
children.push(makeTable([
  ['Area', 'Requirement'],
  ['Error handling', 'Every component degrades gracefully — skip-and-continue, log, no half-broken recs surfaced to user'],
  ['Cost controls', 'Hard daily LLM spend cap per account; alert at 80%; circuit breaker at 100%'],
  ['Cold start', 'Day-0 customer gets prompt recs immediately from seed topics; no empty Opportunities tab'],
  ['Empty states', 'When customer is winning everything, surface monitoring / defensive recs'],
  ['Audit trail', 'Log every input per rec (data snapshot, prompt template, model, timestamp). "How we generated this" expandable on rec card'],
  ['Confidence scoring', 'Each rec carries high / medium / low confidence + reason'],
  ['Conflict resolver', 'Detect contradictory recs before surfacing; merge or pick winner'],
  ['Scraper compliance', 'Respect robots.txt; rate-limit per domain; identify UA; honor Cloudflare blocks'],
  ['Brand kit ingestion', 'Upload (PDF or paste) at onboarding; stored as system prompt per account'],
  ['Bulk actions', 'Multi-select + bulk accept/reject on Opportunities'],
  ['Notifications', 'Weekly email digest of new recs + lift data'],
  ['Latency budget', 'Opportunities tab < 2s load; brief generation async with visible status'],
  ['Data isolation', 'Row-level: every query filters by account_id AND brand_id'],
], [2000, 7360]));

// 13. Out of Scope
children.push(h1('13. Explicitly Out of Scope for V1'));
children.push(makeTable([
  ['Item', 'Tag'],
  ['CMS auto-publish (WordPress, Sanity, Contentful)', 'V2'],
  ['Agentic auto-execution', 'V2'],
  ['No-code workflow builder', 'V2'],
  ['ML ranker (replaces hand-tuned scoring)', 'V2'],
  ['YouTube monitoring', 'V2'],
  ['Multi-language UI', 'V2'],
  ['Mobile UX polish', 'V2'],
  ['White-label for agencies', 'V1.5'],
  ['Public API access', 'V2'],
  ['Approval workflows (agency → client)', 'V1.5'],
  ['Free public GEO Audit tool', 'V1.5'],
  ['DataForSEO / Ahrefs / SEMrush integration', 'V1.5'],
  ['Pre-built vertical templates', 'V1.5 (after 5 clients)'],
  ['Brand perception shift recs', 'V2'],
  ['Journalist pitch recs', 'V2'],
  ['Seasonality + persona + geographic prompt expansion', 'V2'],
  ['Real-time trending discovery', 'V2'],
], [8200, 1160]));

// Footer note
children.push(rule());
children.push(small('Document version: V1.0 — Internal engineering specification. Scope and decisions locked. Changes require product sign-off.'));

// ───── Build Document ───────────────────────────────────────────────────────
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
