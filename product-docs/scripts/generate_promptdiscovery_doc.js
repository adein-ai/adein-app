// Prompt Discovery Engine + Competitor Prompt Mining — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/PromptDiscovery_DeepDive.docx';
const ASSETS = '/Users/tejsuniverse/Claude Code/ClerAEO/assets';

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

// Title
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'Prompt Discovery + Competitor Mining', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · 5-Source Signal Composite with Google Volume Anchor + Reddit Subreddit Recommendations',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'Prompt Discovery Engine helps customers find prompts worth tracking beyond what they add manually. ' +
  'Competitor Prompt Mining extracts the prompts competitors are winning by looking at where AI answers ' +
  'cite them. Both feed the "Prompt recommendation" rec type (from Cluster 4) and surface Reddit subreddit ' +
  'engagement recommendations alongside each candidate.'
));
children.push(makeTable([
  ['Component', 'Role', 'Cost'],
  ['Google Keyword Planner API', 'Free ranged volume data — anchor signal (50% weight)', '$0 — free with Google Ads account'],
  ['Google Autocomplete', 'Presence proxy (15% weight)', '$0 — scraping'],
  ['Google Trends', 'Direction (15% weight)', '$0 — with graceful degradation'],
  ['Reddit API', 'Discussion count + subreddit recommendations (10% weight)', '$0 — public API + rate limits handled'],
  ['LLM Haiku brainstorm', 'Semantic expansion (10% weight)', '~$0.005 per run'],
  ['Competitor Citation reverse-lookup', 'Highest-signal source — competitor cited, customer not', '$0 — uses existing data'],
  ['Competitor Site Scraping', 'On-demand only — extract likely target queries from titles', '~$0.05 per competitor'],
], [3000, 4400, 1960]));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Reuses from earlier clusters: '),
  txt('OpenAI text-embedding-3-small (from Cluster 5\'s Cannibalization Detector) for semantic dedup. ' +
      'Playwright crawler (from GEO Audit) for on-demand competitor site scraping. Opportunity Store ' +
      '(Cluster 4) for surfacing prompt recommendations as scorecards.'),
]));
children.push(...code(
  'Trigger points:\n' +
  '  1. At onboarding — AFTER customer completes tracked prompt setup\n' +
  '  2. Weekly refresh — Monday 03:00 UTC (jittered per account ±90 min\n' +
  '     to avoid thundering herd)\n' +
  '\n' +
  'Constraints:\n' +
  '  - Locale is per-account, chosen at onboarding (default US-EN)\n' +
  '  - Multi-market support is a V1.5 upgrade\n' +
  '  - Reddit recommendations shown as attribution alongside prompt candidates\n' +
  '  - Full Reddit rec type (with attribution) deferred to Cluster 10'
));

children.push(...image('promptdiscovery_pipeline.png', 550, 620,
  'Figure 1. Full Prompt Discovery pipeline — 5 sources, semantic dedup, weighted composite scoring.'));

children.push(pagebreak());

// 3. Signal Composite
children.push(h1('3. Signal Composite'));
children.push(para(
  'The signal score anchors on Google Keyword Planner volume tiers. Other signals adjust, they don\'t ' +
  'replace. This solves the validity gap where LLM-brainstorm-only prompts could otherwise inflate to 5/5.'
));

children.push(...image('promptdiscovery_weights.png', 580, 380,
  'Figure 2. Composite weighting — Google volume anchors 50% of the score.'));

children.push(h2('3.1 Weight Breakdown'));
children.push(makeTable([
  ['Signal', 'Weight', 'What it contributes', 'Failure behavior'],
  ['Google Volume', '50%', 'Ranged monthly search volume (anchor)', 'If no data → prompt drops from surface'],
  ['Autocomplete', '15%', 'Presence in Google Autocomplete', 'Degrades to 0, other signals fill'],
  ['Trends', '15%', 'Rising / stable / falling direction', 'On 429, skipped for that run'],
  ['Reddit', '10%', 'Discussion count + subreddit availability', 'On rate limit, cached results used'],
  ['LLM Brainstorm', '10%', 'Semantic expansion — new candidates only', 'Filtered by Google volume validation'],
], [2000, 900, 3400, 3060]));

children.push(h2('3.2 Volume Tier Handling'));
children.push(para(
  'Google Keyword Planner returns ranges (e.g., 1K–10K, 10K–100K). Within-tier granularity is lost — a ' +
  '1,001/month prompt scores the same as a 9,999/month prompt. This is a known V1 limitation; Keywords ' +
  'Everywhere API in V1.5 provides exact numbers.'
));

children.push(...code(
  'Volume tier → weight contribution:\n' +
  '\n' +
  '  100M+/month       →  50 points\n' +
  '  10M-100M          →  45 points\n' +
  '  1M-10M            →  40 points\n' +
  '  100K-1M           →  30 points\n' +
  '  10K-100K          →  20 points\n' +
  '  1K-10K            →  10 points\n' +
  '  100-1K            →   5 points\n' +
  '  0-100 or no data  →   0 (excluded)\n' +
  '\n' +
  'Volume score = tier_points × 1.0 (this is 50% of composite pre-normalization)'
));

children.push(pagebreak());

// 4. Prompt Discovery
children.push(h1('4. Prompt Discovery Engine'));

children.push(h2('4.1 Data Source Details'));
children.push(makeTable([
  ['Source', 'Fetch method', 'Rate limit strategy', 'Cache TTL'],
  ['Google Keyword Planner', 'Google Ads API', 'Single MCC account for ClerAEO', '30 days per query'],
  ['Google Autocomplete', 'Suggest endpoint scraping', 'Per-query, low frequency', '30 days per seed'],
  ['Google Trends', 'Official 2025 API or unofficial fallback', 'On 429, skip source', '7 days per query'],
  ['Reddit', 'Public API (OAuth)', 'Token bucket global limiter + queue', '7 days per subreddit lookup'],
  ['LLM Brainstorm', 'Claude Haiku 4.5', 'Cost cap check first', 'None — regenerated per discovery run'],
], [2500, 2400, 2400, 1960]));

children.push(h2('4.2 Reddit Subreddit Recommendation Logic'));
children.push(paraMixed([
  bold('New feature: '),
  txt('When Reddit signal is strong on a prompt, we surface not just a discussion count but a specific subreddit and top threads for the customer to engage in. Customers don\'t have to search Reddit themselves.'),
]));

children.push(...code(
  'For each candidate prompt:\n' +
  '  1. Search Reddit API for the prompt topic → get matching subreddits\n' +
  '  2. Rank subreddits by:\n' +
  '     - Relevance to prompt topic (60% weight)\n' +
  '     - Subscriber count (25% weight)\n' +
  '     - Activity in last 30 days — post count (15% weight)\n' +
  '     - Competitor absence bonus (up to 15% adjustment, capped)\n' +
  '  3. If top subreddit relevance < 0.6 → omit Reddit rec (don\'t force it)\n' +
  '  4. Else: surface subreddit name + top 1-3 recent high-engagement threads\n' +
  '\n' +
  'Displayed on prompt discovery card:\n' +
  '  Reddit Recommendation:\n' +
  '  → Engage in r/running (2.3M subscribers, 47 threads on this topic\n' +
  '    in last 30d)\n' +
  '  → 2 competitors already mentioned in top threads; you\'re not\n' +
  '  → Top thread to engage: "Best trail shoes for flat feet 2026?"\n' +
  '    (posted 3d ago, 89 comments)'
));

children.push(h2('4.3 Semantic Deduplication'));
children.push(para(
  'Each source produces overlapping candidates ("best trail running shoes" vs "trail running shoes best 2026"). ' +
  'Naive string dedup misses these. We use embeddings.'
));
children.push(...code(
  'For all candidate prompts (across sources):\n' +
  '  embeddings = openai.embed(prompts, model="text-embedding-3-small")\n' +
  '  for each pair (a, b):\n' +
  '    if cosine_similarity(embeddings[a], embeddings[b]) >= 0.90:\n' +
  '      merge — keep the one with highest signal composite\n' +
  '\n' +
  'Cost: ~$0.02 per million tokens. At 100 candidates × 15 tokens each\n' +
  '= 1500 tokens = essentially free.'
));

children.push(pagebreak());

// 5. Competitor Prompt Mining
children.push(h1('5. Competitor Prompt Mining'));

children.push(h2('5.1 Two Approaches'));
children.push(makeTable([
  ['Approach', 'What it does', 'When enabled'],
  ['Citation reverse-lookup', 'For each tracked competitor, find prompts where they are cited but customer is not', 'Automatic on every weekly discovery run'],
  ['Competitor site scraping', 'Crawl competitor blog/content, extract likely target queries from titles and H1s', 'On-demand only, user triggers'],
], [2600, 4400, 2360]));

children.push(h2('5.2 Citation Reverse-Lookup'));
children.push(...code(
  'For each tracked competitor:\n' +
  '  Find prompts in visibility data where:\n' +
  '    competitor.brand_mentioned = true\n' +
  '    AND our_brand.brand_mentioned = false\n' +
  '    AND time_window = last 7 days\n' +
  '\n' +
  '  Filter to prompts NOT already in customer\'s tracked_prompts\n' +
  '  Surface top 10 per competitor by frequency\n' +
  '  Attach competitor context: "runnersworld.com cited in 4 of 5 samples"'
));

children.push(h2('5.3 Fallback When Customer Has No Competitors Added'));
children.push(paraMixed([
  bold('Locked: '),
  txt('If customer hasn\'t added competitors, Prompt Discovery still works (Autocomplete + Trends + Reddit + LLM sources). Competitor Mining half is disabled. Onboarding shows nudge: "Add competitors to unlock competitor prompt mining." If customer skips, we suggest 3-5 likely competitors via LLM Haiku call using brand kit context — user confirms before adding.'),
]));

children.push(h2('5.4 Competitor Site Scraping — On-Demand Only'));
children.push(para(
  'On-demand only (not automatic) for two reasons: (1) respects competitor robots.txt without constant ' +
  'crawling pressure, (2) cost predictability — customer triggers it when they need it.'
));
children.push(...code(
  'When user clicks "Scan competitor content" for a specific competitor:\n' +
  '  1. Check robots.txt allows access\n' +
  '  2. Playwright crawls sitemap OR homepage → top 100 URLs\n' +
  '  3. Extract titles + H1s → LLM Haiku turns them into likely target queries\n' +
  '  4. Cross-check each query with our tracked prompts (dedup)\n' +
  '  5. Score with same volume-anchored composite\n' +
  '\n' +
  'Cost: ~$0.05 per competitor scrape (100 pages × $0.001 crawl + $0.005 LLM)\n' +
  'Rate limit: 1 competitor scrape per brand per day'
));

children.push(pagebreak());

// 6. Worked Example
children.push(h1('6. Worked Example — Acme Discovery Run'));
children.push(...code(
  '=== Weekly discovery run for Acme (Pro tier) ===\n' +
  '\n' +
  'Seed context: Acme\'s tracked prompts + brand kit\n' +
  '  ("running shoes, trail running, flat feet, performance footwear")\n' +
  '\n' +
  'Source outputs (raw counts before dedup):\n' +
  '  Autocomplete:     32 candidates\n' +
  '  Trends:           18 candidates\n' +
  '  Reddit:           47 candidates\n' +
  '  LLM brainstorm:   20 candidates\n' +
  '  Total raw:       117 candidates\n' +
  '\n' +
  'After semantic dedup (embedding similarity >= 0.90):  73 unique\n' +
  '\n' +
  'Google Keyword Planner validation:\n' +
  '  16 candidates return "no data" tier → dropped\n' +
  '  57 remaining candidates keep their volume tier\n' +
  '\n' +
  'Competitor reverse-lookup adds:\n' +
  '  runnersworld.com wins 8 prompts Acme doesn\'t track\n' +
  '  wirecutter.com wins 5 prompts\n' +
  '  Total: 13 competitor-mined candidates → 70 unique after dedup\n' +
  '\n' +
  'Composite scoring per candidate:\n' +
  '  "best trail running shoes for flat feet"\n' +
  '  → Volume: 10K-100K tier (weight 20)                            = 20\n' +
  '  → Autocomplete: yes (weight 15 × 1.0)                           = 15\n' +
  '  → Trends: +40% (weight 15 × 0.85)                              = 12.75\n' +
  '  → Reddit: 47 threads + strong subreddit (weight 10 × 1.0)      = 10\n' +
  '  → LLM brainstorm: yes (weight 10 × 0.5)                         = 5\n' +
  '  → Total: 62.75 → scaled to 1-5 = 4/5\n' +
  '\n' +
  'Reddit subreddit recommendation for this prompt:\n' +
  '  r/running (2.3M subs, 47 threads on topic, competitor Wirecutter mentioned)\n' +
  '  Top thread: "Best trail shoes for flat feet 2026?" (3d ago, 89 comments)\n' +
  '\n' +
  'Final surface: top N candidates ranked by composite (surface count is\n' +
  'a Needs Discussion item — see Section 8).'
));

// 7. Locked Decisions
children.push(h1('7. Locked Decisions'));
children.push(makeTable([
  ['#', 'Decision', 'Locked Choice'],
  ['D1', 'Sources enabled in V1', 'All 5: GKP, Autocomplete, Trends, Reddit, LLM brainstorm'],
  ['D2', 'Discovery frequency', 'At onboarding (after tracked prompts) + weekly Monday'],
  ['D3', 'Weekly run timing', 'Monday 03:00 UTC ±90 min jitter per account'],
  ['D4', 'User action on candidates', 'Approve each individually — no auto-add'],
  ['D5', 'Duplicate handling', 'Hide prompts already in tracked_prompts'],
  ['D6', 'Signal score display', '1-5 composite with source attribution breakdown'],
  ['G1', 'Volume anchor source', 'Google Keyword Planner API — single ClerAEO MCC account'],
  ['G2', 'Volume tier weight', '50% of composite score'],
  ['G3', 'Volume cache TTL', '30 days per query'],
  ['G4', 'Volume tier mapping', 'Ranged buckets from 0-100 to 100M+, tier-based weight'],
  ['G5', 'LLM brainstorm filtering', 'Volume validation drops "no data" candidates'],
  ['R1', 'Reddit rec attached to discovery card', 'Yes — subreddit + top threads'],
  ['R2', 'Subreddit ranking', 'Relevance 60% + subscribers 25% + activity 15% + competitor absence bonus (capped 15%)'],
  ['R3', 'Reddit rec relevance threshold', '>= 0.6 or omit'],
  ['R4', 'Reddit cache TTL', '7 days per subreddit lookup'],
  ['R5', 'Reddit weight in composite', '10% — anchors on volume, not Reddit alone'],
  ['S1', 'Semantic dedup method', 'OpenAI text-embedding-3-small, threshold >= 0.90'],
  ['C1', 'Citation reverse-lookup', 'Automatic on weekly discovery, up to 10 prompts per competitor'],
  ['C2', 'Competitor site scraping', 'On-demand only, 1 per brand per day'],
  ['C3', 'Robots.txt compliance', 'Inherited from Cluster 5 crawler patterns'],
  ['C4', 'Competitor mining fallback', 'LLM suggests competitors from brand kit if none tracked'],
  ['L1', 'Locale', 'Per-account, chosen at onboarding (default US-EN)'],
  ['G6', 'Trends failure handling', 'Skip source, composite computed from remaining'],
  ['G7', 'Signal source independence', 'Each source runs in parallel with graceful degradation'],
  ['P1', 'Attribution for Reddit recs', 'V1 = directional guidance only, full attribution in Cluster 10'],
], [500, 3800, 5060]));

children.push(pagebreak());

// 8. NEEDS DISCUSSION
children.push(h1('8. Needs Engineering Discussion'));
children.push(paraMixed([
  bold('This section flags open questions that need explicit engineering-team discussion before build starts.'),
]));

children.push(h2('8.1 Number of Prompts to Surface Per Source — OPEN'));
children.push(para(
  'How many candidate prompts should the UI ultimately show the customer? Options range from "25 total ranked ' +
  'across all sources" to "10 per source × 5 sources = 50 total organized by source." This is a UX vs data-density ' +
  'tradeoff that needs explicit product/engineering agreement.'
));
children.push(makeTable([
  ['Option', 'Behavior', 'UX character'],
  ['A. 25 total, ranked', 'Merge all sources, score, show top 25', 'Simplest UX. Less overwhelming.'],
  ['B. 10 per source', 'Show 10 top prompts from each source separately, 50 total', 'Data density. User sees where signal came from.'],
  ['C. Adaptive per tier', 'Standard: 15, Pro: 25, Studio/Agency: 40', 'Matches tier value proposition.'],
], [2500, 4200, 2660]));
children.push(paraMixed([
  bold('Discussion needed on: '),
  txt('(1) Which option? (2) If A or C, how are the ties handled at cutoff — is the 26th candidate lost or shown in a "more" list? (3) If B, do we let users hide sources they don\'t trust?'),
]));

children.push(h2('8.2 Google Ads MCC Account Setup Ownership — OPEN'));
children.push(para(
  'One-time setup task, but blocks the entire cluster if not done. Needs an owner and timeline before ' +
  'build begins. Roughly 30 min of setup + approval wait time (Google reviews new MCC accounts).'
));

children.push(pagebreak());

// 9. STRESS TEST
children.push(h1('9. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Google Keyword Planner API rate limits at scale'));
children.push(paraMixed([bold('Problem: '), txt('At 500+ customers doing weekly discovery, we hit ~50k lookups/month. Google Ads API free tier has quotas.')]));
children.push(paraMixed([bold('Fix: '), txt('Cache volume tier lookups for 30 days per query. Volume doesn\'t change fast. Actual API calls drop ~85%. Well within quotas even at 1K customers.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G3.')]));

children.push(h3('Issue 2 — Reddit API rate limits (60 req/min)'));
children.push(paraMixed([bold('Problem: '), txt('25 prompts × 3-5 API calls per prompt × discovery runs per weekly cycle × customer count hits Reddit limits.')]));
children.push(paraMixed([bold('Fix: '), txt('Three-layer: (a) 7-day cache per subreddit lookup, (b) token bucket global rate limiter, (c) queue discovery runs across customers with 90-min jitter.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via R4 + D3.')]));

children.push(h3('Issue 3 — Google Trends 429s cascade and break the discovery run'));
children.push(paraMixed([bold('Problem: '), txt('Google Trends notoriously unreliable. A 429 during Trends fetch shouldn\'t fail the whole job.')]));
children.push(paraMixed([bold('Fix: '), txt('Each of the 5 sources runs independently. Trends failure = 0 contribution from that source. Composite computed from remaining sources.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G6 + G7.')]));

children.push(h3('Issue 4 — Volume ranges are huge (1K-10K is a 10x span)'));
children.push(paraMixed([bold('Problem: '), txt('Free-tier Google returns ranges. A 1,001/month query scores same as 9,999/month.')]));
children.push(paraMixed([bold('Fix: '), txt('ACCEPTED as V1 limitation. Within-tier, Reddit + Trends direction serve as tiebreakers. Keywords Everywhere API in V1.5 provides exact numbers and closes this gap.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — documented V1 limitation.')]));

children.push(h3('Issue 5 — Semantic duplicate detection across sources'));
children.push(paraMixed([bold('Problem: '), txt('Different sources produce same-intent prompts in different phrasings. Naive string dedup misses these.')]));
children.push(paraMixed([bold('Fix: '), txt('OpenAI text-embedding-3-small (already used in Cluster 5 Cannibalization). Threshold >= 0.90. Trivial cost.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via S1.')]));

children.push(h3('Issue 6 — Reddit "competitor absence bonus" recommends niche subreddits'));
children.push(paraMixed([bold('Problem: '), txt('Competitor absence bonus could inflate an obscure subreddit (100 subs, competitor not there) over a real one (2M subs, competitor present).')]));
children.push(paraMixed([bold('Fix: '), txt('Cap bonus at 15% of composite score. Subscriber count + activity remain dominant factors. Larger subreddits always outrank niche ones for reach.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via R2.')]));

children.push(h3('Issue 7 — Onboarding discovery timing'));
children.push(paraMixed([bold('Problem: '), txt('"At onboarding" — but when? Before customer adds tracked prompts, we have no context.')]));
children.push(paraMixed([bold('Fix: '), txt('Trigger AFTER tracked prompt setup completes. Uses their prompts + brand kit as context for biased suggestions.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via D2.')]));

children.push(h3('Issue 8 — Customer with no tracked competitors — citation reverse-lookup empty'));
children.push(paraMixed([bold('Problem: '), txt('Competitor Mining half of the feature returns empty. Bad UX.')]));
children.push(paraMixed([bold('Fix: '), txt('(a) Prompt Discovery half still works. (b) Show onboarding nudge to add competitors. (c) LLM Haiku suggests 3-5 likely competitors from brand kit, user confirms.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via C4.')]));

children.push(h3('Issue 9 — Reddit subreddit match returns nothing for niche B2B queries'));
children.push(paraMixed([bold('Problem: '), txt('If we hard-require a subreddit rec, forced matches produce noise for very niche queries.')]));
children.push(paraMixed([bold('Fix: '), txt('If top subreddit relevance < 0.6, omit Reddit rec for that prompt. Show volume + trends + competitor signals only. Better skip than force bad rec.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via R3.')]));

children.push(h3('Issue 10 — LLM brainstorm hallucinations produce nonsense prompts'));
children.push(paraMixed([bold('Problem: '), txt('Claude Haiku might produce phrases nobody actually searches for.')]));
children.push(paraMixed([bold('Fix: '), txt('LLM brainstorm output goes through same volume check as other sources. Prompts with "no data" tier get dropped.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G5.')]));

children.push(h3('Issue 11 — Locale/language for multi-market brands'));
children.push(paraMixed([bold('Problem: '), txt('Customer serves US and UK. Which Google locale for keyword lookups? Volumes differ by geo.')]));
children.push(paraMixed([bold('Fix: '), txt('ACCEPTED as V1 limitation. Single locale per account at onboarding. Multi-market V1.5.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — V1 limitation.')]));

children.push(h3('Issue 12 — Attribution loop for Reddit engagement recommendations'));
children.push(paraMixed([bold('Problem: '), txt('We recommend engaging in r/running. Customer engages. How do we know it worked?')]));
children.push(paraMixed([bold('Fix: '), txt('V1 = directional guidance only, no attribution. Full Reddit rec type with attribution in Cluster 10 (Forum Monitor).')]));
children.push(paraMixed([bold('Status: '), txt('DOCUMENTED — V1 shows the rec without attribution, Cluster 10 upgrade path.')]));

children.push(pagebreak());

// 10. Edge Case Matrix
children.push(h1('10. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Google Ads MCC account not yet approved', 'Discovery uses 4 remaining sources; volume tier column shows "pending"'],
  ['Reddit API returns 429 mid-run', 'Cached results used; if no cache, Reddit contribution = 0 for that prompt'],
  ['LLM brainstorm returns duplicate of tracked prompt', 'Semantic dedup catches it, discarded before scoring'],
  ['Customer paste brand kit is empty', 'LLM brainstorm uses only tracked prompts as context'],
  ['Autocomplete returns no suggestions for niche seed', 'Autocomplete contribution = 0, other sources fill'],
  ['Competitor site scraping blocked by robots.txt', 'Return "cannot access" message, skip that competitor'],
  ['Weekly discovery run overlaps with sampling job', 'Discovery runs Monday 03:00 UTC (jittered); sampling in 6am/6pm windows. No collision.'],
  ['Customer adds a new tracked prompt during a discovery run', 'That prompt excluded from candidates in the current run; visible next run'],
  ['Cost cap hit mid-discovery for an account', 'LLM brainstorm skipped for that account (only paid source in flow); other sources still run'],
  ['Two accounts share exact same tracked prompt', 'Volume tier lookup cache hits, shared cost benefit'],
  ['Reddit subreddit is banned or removed', 'Detect via API 404, skip that subreddit, use next best in ranking'],
  ['Discovery finds < N candidates due to niche topic', 'Show what we found; message "Add more topics for wider discovery"'],
], [3500, 5860]));

children.push(pagebreak());

// 11. Engineering Implementation
children.push(h1('11. Engineering Implementation'));

children.push(h2('11.1 Schema Additions'));
children.push(...code(
  '-- Prompt discovery run tracking\n' +
  'CREATE TABLE prompt_discovery_runs (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    trigger TEXT NOT NULL,  -- \'onboarding\' | \'weekly\'\n' +
  '    started_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    completed_at TIMESTAMPTZ,\n' +
  '    candidates_surfaced INT DEFAULT 0,\n' +
  '    sources_ok TEXT[],  -- which sources succeeded\n' +
  '    sources_failed TEXT[],\n' +
  '    UNIQUE (account_id, brand_id, DATE(started_at))\n' +
  ');\n' +
  '\n' +
  '-- Cached candidate prompts before user approval\n' +
  'CREATE TABLE prompt_candidates (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    discovery_run_id UUID REFERENCES prompt_discovery_runs(id),\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    prompt_text TEXT NOT NULL,\n' +
  '    signal_score NUMERIC(3,1),  -- 1.0 - 5.0\n' +
  '    volume_tier TEXT,   -- \'0-100\', \'100-1K\', ..., \'100M+\'\n' +
  '    sources_contributed TEXT[],\n' +
  '    reddit_subreddit TEXT,\n' +
  '    reddit_top_threads JSONB,\n' +
  '    status TEXT DEFAULT \'pending\',  -- pending / approved / rejected\n' +
  '    created_at TIMESTAMPTZ DEFAULT NOW()\n' +
  ');\n' +
  '\n' +
  '-- Volume tier cache (30-day TTL)\n' +
  'CREATE TABLE volume_tier_cache (\n' +
  '    query_hash TEXT PRIMARY KEY,\n' +
  '    volume_tier TEXT NOT NULL,\n' +
  '    locale TEXT NOT NULL,\n' +
  '    cached_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    UNIQUE (query_hash, locale)\n' +
  ');'
));

children.push(h2('11.2 Discovery Run Orchestration'));
children.push(...code(
  'def run_discovery(account_id, brand_id, trigger):\n' +
  '    run_id = db.create_discovery_run(account_id, brand_id, trigger)\n' +
  '    seed_context = build_seed_context(account_id, brand_id)\n' +
  '\n' +
  '    # Sources run in parallel, each with independent failure handling\n' +
  '    sources = {}\n' +
  '    with concurrent.futures.ThreadPoolExecutor() as executor:\n' +
  '        futures = {\n' +
  '            \'autocomplete\': executor.submit(fetch_autocomplete, seed_context),\n' +
  '            \'trends\': executor.submit(fetch_trends, seed_context),\n' +
  '            \'reddit\': executor.submit(fetch_reddit_candidates, seed_context),\n' +
  '            \'llm_brainstorm\': executor.submit(fetch_llm_brainstorm, seed_context, account_id),\n' +
  '            \'competitor_citation\': executor.submit(fetch_competitor_citations, brand_id),\n' +
  '        }\n' +
  '        for name, future in futures.items():\n' +
  '            try:\n' +
  '                sources[name] = future.result(timeout=60)\n' +
  '            except (Exception,) as e:\n' +
  '                log_source_failure(run_id, name, e)\n' +
  '                sources[name] = []  # graceful degradation\n' +
  '\n' +
  '    # Merge, dedup, score\n' +
  '    all_candidates = sum(sources.values(), [])\n' +
  '    unique_candidates = semantic_dedup(all_candidates, threshold=0.90)\n' +
  '\n' +
  '    # Anchor scores with volume (validates and drops "no data" candidates)\n' +
  '    scored = []\n' +
  '    for candidate in unique_candidates:\n' +
  '        volume_tier = get_volume_tier_cached(candidate.text, locale=account.locale)\n' +
  '        if volume_tier is None or volume_tier == \'no_data\':\n' +
  '            continue  # drop candidates with no Google validation\n' +
  '        candidate.volume_tier = volume_tier\n' +
  '        candidate.signal_score = compute_composite_score(candidate, sources)\n' +
  '        candidate.reddit_recommendation = get_reddit_rec(candidate, threshold=0.6)\n' +
  '        scored.append(candidate)\n' +
  '\n' +
  '    scored.sort(key=lambda c: c.signal_score, reverse=True)\n' +
  '    surface_top_n = get_surface_count()  # NEEDS ENGINEERING DISCUSSION\n' +
  '    db.save_candidates(run_id, scored[:surface_top_n])\n' +
  '    db.complete_discovery_run(run_id, len(scored[:surface_top_n]))'
));

children.push(h2('11.3 Composite Score Function'));
children.push(...code(
  'VOLUME_TIER_POINTS = {\n' +
  '    \'100M+\': 50, \'10M-100M\': 45, \'1M-10M\': 40,\n' +
  '    \'100K-1M\': 30, \'10K-100K\': 20, \'1K-10K\': 10,\n' +
  '    \'100-1K\': 5, \'0-100\': 0, \'no_data\': 0,\n' +
  '}\n' +
  '\n' +
  'def compute_composite_score(candidate, sources):\n' +
  '    volume_pts = VOLUME_TIER_POINTS[candidate.volume_tier]  # up to 50\n' +
  '\n' +
  '    autocomplete_pts = 15 if candidate.text in sources[\'autocomplete\'] else 0\n' +
  '\n' +
  '    trends_direction = get_trends_direction(candidate.text, sources[\'trends\'])\n' +
  '    trends_pts = 15 * trends_direction  # 0.0 to 1.0 multiplier\n' +
  '\n' +
  '    reddit_data = sources[\'reddit\'].get(candidate.text)\n' +
  '    reddit_pts = 10 * min(1.0, (reddit_data.thread_count / 30)) if reddit_data else 0\n' +
  '\n' +
  '    llm_pts = 10 * 0.5 if candidate.text in sources[\'llm_brainstorm\'] else 0\n' +
  '\n' +
  '    total = volume_pts + autocomplete_pts + trends_pts + reddit_pts + llm_pts\n' +
  '    # Max possible: 100. Scale to 1-5.\n' +
  '    return round(1 + (total / 100) * 4, 1)'
));

children.push(pagebreak());

// 12. V1.5 Upgrade Path
children.push(h1('12. V1.5 Upgrade Path'));
children.push(paraMixed([
  bold('Mandatory upgrades committed for V1.5:'),
]));

children.push(makeTable([
  ['#', 'V1.5 Upgrade', 'What it does', 'Why V1.5 (not V1)'],
  ['U1', 'Keywords Everywhere API integration', 'Real exact volume numbers replace Google Keyword Planner ranges. Signal composite becomes more precise within tiers.', '$5/month cost. Better data quality worth the small subscription once customer count amortizes it.'],
  ['U2', 'Multi-market / multi-locale support', 'Customer can select multiple markets (US-EN, UK-EN, DE-DE, etc.). Discovery runs per market. Volume tiers per market.', 'Multi-market complexity across every downstream feature — locked as V1 = single locale per account.'],
  ['U3', 'Full Reddit rec type (Cluster 10)', 'Reddit recommendations become their own scorecard type with impact scoring, "Fixed" button, and attribution. Extends from discovery hint to first-class action.', 'Attribution tracking is complex, Cluster 10 (Forum Monitor) is already scoped for this.'],
  ['U4', 'Quora added as second discussion source', 'Alongside Reddit. Same rec pattern (recommend specific Quora topics/questions).', 'Cluster 10 (Forum Monitor) scope.'],
  ['U5', 'Guided regeneration of brainstorm', 'User can hint "more B2B focused" or "more question-format" — Claude Haiku uses hints in prompt.', 'Nice UX polish, low urgency for V1.'],
  ['U6', 'Prompt candidate export', 'Export to CSV/PDF for offline review by team.', 'V1 in-app approval flow sufficient for first customers.'],
], [500, 2800, 3600, 2460]));

// 13. Not in V1 (Parked)
children.push(h1('13. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['Ahrefs / SEMrush API integration', 'Google Keyword Planner (free) + V1.5 Keywords Everywhere are sufficient. Ahrefs adds $500+/month.'],
  ['Real absolute LLM query volumes', 'Data doesn\'t exist affordably — only LLM providers have this. Google search volume is the industry-standard proxy.'],
  ['Auto-add discovered prompts (skip approval)', 'V1 = human approval required. Auto-add power-user feature for V2.'],
  ['Prompt candidate filtering / advanced search UI', 'V1 = simple ranked list. Filter UI post-launch.'],
  ['Historical discovery run history', 'V1 = latest run only. History view V1.5+.'],
  ['Cross-account competitor benchmarking', 'V2 — needs 6+ months of cross-customer data.'],
  ['Automated competitor discovery from scratch', 'V1 = customer adds competitors OR LLM suggests from brand kit. Automated discovery V1.5+.'],
  ['Prompt candidate scheduling ("run discovery every 2 weeks")', 'V1 = weekly fixed. Custom cadence V1.5.'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('14. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('14.1 Google Search Console integration = a cost optimizer (moved to V1.5)'));
children.push(paraMixed([bold('New framing: '), txt('When a customer connects Google Search Console (free, their own account), we get their real search-query volume for free — which REPLACES the paid volume API (DataForSEO/Keywords Everywhere) for that customer. GSC is now positioned as a cost optimizer, not just a data source. Ships V1.5.')]));

children.push(h2('14.2 STILL OPEN — Google Ads MCC account (critical path)'));
children.push(paraMixed([bold('Unresolved blocker: '), txt('Google Keyword Planner (the V1 volume anchor) requires a single ClerAEO Google Ads Manager (MCC) account. Google reviews/approves new MCC accounts on their own timeline. This has NO OWNER and NO DATE assigned — and it blocks the volume-anchor half of Prompt Discovery. Assign an owner and start the approval this week, or Prompt Discovery ships without volume data.')]));

children.push(h2('14.3 Prompt surface count — still needs engineering discussion'));
children.push(para('Section 8.1 (how many candidates to show: 25 total vs per-source vs per-tier) remains an OPEN decision to settle with the engineer before building this UI. Logged in DECISION_LOG.md open items.'));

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
