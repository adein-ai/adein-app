// Free Features — AI Insights Tab (V1) — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/FreeFeatures_DeepDive.docx';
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
  children: [new TextRun({ text: 'Free Features — AI Insights Tab', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · 3 Zero-Cost Features Leveraging Existing Data + V1.5 Roadmap for 3 More',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'The AI Insights tab is a dedicated section in the dashboard where customers see summary and context ' +
  'about their AEO performance — separate from Opportunities (which is where actions live). All V1 free ' +
  'features here leverage data ClerAEO already collects, adding zero net-new LLM cost.'
));
children.push(para(
  'Purpose: help customers understand WHAT is happening in their AI visibility landscape, complementing ' +
  'the Opportunities tab which shows WHAT TO DO about it.'
));

children.push(...image('free_insights_tab.png', 550, 460,
  'Figure 1. AI Insights tab layout — 3 V1 features + 3 V1.5 features visible with progressive disclosure.'));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Data sources reused from earlier clusters: '),
  txt('Visibility scoring (Cluster 1), Metrics — Mention/Position/W-W Change (Cluster 2), LLM Matrix (Cluster 3), Opportunity Store (Cluster 4), Attribution Tracker (Cluster 8).'),
]));
children.push(...code(
  'Zero net-new LLM cost. All 3 V1 features use pure SQL aggregations\n' +
  'against existing tables. Insights tab is a read-only view.\n' +
  '\n' +
  'V1 Feature 1 — Competitor Weakness Radar:\n' +
  '  Data source: LLM Matrix (Cluster 3)\n' +
  '  Query: identify competitor LLM cells with gap ≥15 points below their best cell\n' +
  '\n' +
  'V1 Feature 2 — Prompt Performance Ranking:\n' +
  '  Data source: Samples table (Cluster 1)\n' +
  '  Query: aggregate visibility per prompt over last 7 days, rank\n' +
  '\n' +
  'V1 Feature 3 — LLM Ranking Card:\n' +
  '  Data source: LLM Matrix (Cluster 3)\n' +
  '  Query: aggregate visibility per LLM across all customer prompts, sort'
));

children.push(pagebreak());

// 3. Feature 1 — Competitor Weakness Radar
children.push(h1('3. Feature 1 — Competitor Weakness Radar'));

children.push(h2('3.1 What It Shows'));
children.push(paraMixed([
  bold('Insight: '),
  txt('For each tracked competitor, highlight which LLMs they perform worst on. If a competitor is weak on the same LLM the customer is strong on — that\'s a strategic opportunity for the customer to double down.'),
]));

children.push(h2('3.2 UI Example'));
children.push(...code(
  '=== Competitor Weakness Radar ===\n' +
  '\n' +
  'runnersworld.com weakest on:\n' +
  '  Copilot (28 out of 100) — gap 45 points below their ChatGPT score\n' +
  '\n' +
  'wirecutter.com weakest on:\n' +
  '  Gemini (34 out of 100) — gap 32 points below their Perplexity score\n' +
  '\n' +
  'Your opportunity:\n' +
  '  You score 78 on Copilot vs runnersworld.com at 28.\n' +
  '  Consider adding more Copilot-optimized content.\n' +
  '\n' +
  'Data based on public LLM answers to your tracked prompts.'
));

children.push(h2('3.3 Trigger and Logic'));
children.push(makeTable([
  ['Aspect', 'Value'],
  ['Trigger', 'Weekly refresh + on-demand tab open'],
  ['Threshold', 'Only show weakness if gap ≥ 15 points (matches Cluster 3 biggest-gap threshold)'],
  ['Data required', '≥ 7 days of samples for both customer and competitor'],
  ['Display when data insufficient', '"Track more competitors to unlock the Competitor Weakness Radar."'],
  ['Cost', 'Zero — pure SQL aggregation'],
], [2500, 6860]));

children.push(h2('3.4 Framing (Important for Trust)'));
children.push(paraMixed([
  bold('Locked copy: '),
  txt('"Data based on public LLM answers to your tracked prompts." Prevents any implication that we track competitor internals — we only see what LLMs say publicly about them.'),
]));

// 4. Feature 2 — Prompt Performance Ranking
children.push(h1('4. Feature 2 — Prompt Performance Ranking'));

children.push(h2('4.1 What It Shows'));
children.push(paraMixed([
  bold('Insight: '),
  txt('Rank all tracked prompts by aggregate visibility score. Customer sees which prompts they win most and which are weakest — helps them decide where to focus attention.'),
]));

children.push(h2('4.2 UI Example'));
children.push(...code(
  '=== Prompt Performance Ranking ===\n' +
  '\n' +
  'Top 3 performing prompts:\n' +
  '  1. "best trail running shoes 2026" — visibility 82\n' +
  '  2. "acme pro 5 review" — visibility 78\n' +
  '  3. "trail shoes for marathons" — visibility 71\n' +
  '\n' +
  'Bottom 3 performing prompts:\n' +
  '  13. "flat feet running arch support" — visibility 24\n' +
  '  14. "shoes for high mileage runners" — visibility 22\n' +
  '  15. "trail shoe cushioning" — visibility 18\n' +
  '\n' +
  'Consider: your weakest prompts are your biggest opportunity to improve.\n' +
  'Consider adding related content or investigating competitor coverage.'
));

children.push(h2('4.3 Trigger and Logic'));
children.push(makeTable([
  ['Aspect', 'Value'],
  ['Trigger', 'Weekly refresh + on-demand tab open'],
  ['Data required', '≥ 5 tracked prompts AND ≥ 14 days of data per prompt'],
  ['Display when data insufficient', '"Track more prompts to unlock the ranking."'],
  ['Sort order', 'Descending by 7-day rolling visibility'],
  ['Top/bottom cap', 'Show top 3 + bottom 3 always. Standard tier (15 prompts) shows full ranking if requested.'],
  ['Data source', 'Samples table (Cluster 1)'],
  ['Cost', 'Zero — pure SQL'],
], [2500, 6860]));

children.push(pagebreak());

// 5. Feature 3 — LLM Ranking Card
children.push(h1('5. Feature 3 — LLM Ranking Card'));

children.push(h2('5.1 What It Shows'));
children.push(paraMixed([
  bold('Insight: '),
  txt('Which of the 5 tracked LLMs (ChatGPT, Perplexity, Gemini, Claude, Copilot) the customer wins most on and which they lose on. Aggregated across all tracked prompts.'),
]));

children.push(h2('5.2 UI Example'));
children.push(...code(
  '=== LLM Ranking Card ===\n' +
  '\n' +
  'Your strength on each LLM:\n' +
  '  ChatGPT     ████████░░  78/100\n' +
  '  Perplexity  ██████░░░░  65/100\n' +
  '  Claude      ███████░░░  71/100\n' +
  '  Gemini      █████░░░░░  52/100\n' +
  '  Copilot     █████░░░░░  48/100  ← weakest\n' +
  '\n' +
  'You win most on: ChatGPT\n' +
  'Weakest on: Copilot (30 points below ChatGPT)\n' +
  '\n' +
  'Your weakest LLM shows highest lift potential — IF this LLM matters\n' +
  'to your audience.'
));

children.push(h2('5.3 Trigger and Logic'));
children.push(makeTable([
  ['Aspect', 'Value'],
  ['Trigger', 'Real-time on tab open'],
  ['Data required', 'Same as LLM Matrix — ≥ 7 days of samples per LLM'],
  ['Redundancy with LLM Matrix', 'LLM Matrix = drill-down grid. LLM Ranking Card = summary top-line insight.'],
  ['Data source', 'LLM Matrix cells aggregated (Cluster 3)'],
  ['Cost', 'Zero — pure SQL'],
], [2500, 6860]));

children.push(pagebreak());

// 6. V1.5 Roadmap (3 features)
children.push(h1('6. V1.5 Roadmap — 3 More Free Features'));

children.push(h2('6.1 AI Insights Weekly Digest'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['What', 'Plain-English weekly recap of what changed. AI-generated summary.'],
  ['Framing', 'Explicitly labeled "AI-generated Weekly Digest" to give confidence it\'s a genuine AI feature.'],
  ['Cost', '~$0.01/brand/month (Haiku)'],
  ['Dependencies', 'Notifications/email infrastructure (deferred V1.5 per Cluster 8)'],
  ['Why V1.5', 'Email infrastructure not built in V1. In-app version could ship earlier but risks split attention.'],
], [2500, 6860]));

children.push(h2('6.2 Category Baseline Comparison'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['What', 'Anonymized aggregate: "Your category average visibility is 48. You\'re at 62 = outperforming peers."'],
  ['Framing', '"Anonymized peer benchmark across similar brands in your category."'],
  ['Cost', 'Zero — pure cross-customer SQL aggregation'],
  ['Dependencies', 'Need ≥ 5 customers per vertical to fire (privacy + statistical validity)'],
  ['Why V1.5', 'Won\'t fire for first 5-10 customers. Build infrastructure V1.5 after real customer base'],
  ['Risk mitigation', 'Strong copy about data source, sample size, verticalization'],
], [2500, 6860]));

children.push(h2('6.3 Attribution Success Streak'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['What', 'Counter + celebration: "3 tasks in a row hit positive lift" or "5 consecutive weeks of measurable gains"'],
  ['Framing', 'Small trust-building UI element'],
  ['Cost', 'Zero — trivial UI + query'],
  ['Dependencies', 'Requires measured tasks from Attribution Tracker to be meaningful'],
  ['Why V1.5', 'V1 customers won\'t have enough measured tasks to see meaningful streaks. Needs 3+ months of usage.'],
], [2500, 6860]));

children.push(pagebreak());

// 7. Locked Decisions
children.push(h1('7. Locked Decisions Summary'));
children.push(makeTable([
  ['#', 'Category', 'Decision', 'Locked Choice'],
  ['V1_1', 'V1 features shipping', 'Feature list', '3: Competitor Weakness Radar, Prompt Performance Ranking, LLM Ranking Card'],
  ['V1_2', 'V1 features UI location', 'Where do they live?', 'Dedicated "AI Insights" tab'],
  ['V1_3', 'V1 features cost', 'Cost impact', 'Zero net-new LLM cost — all use existing data'],
  ['V1_4', 'V1 features refresh', 'When does data update?', 'Weekly refresh + on-demand on tab open'],
  ['V1_5', 'Progressive disclosure', 'How to handle empty states', 'Features unlock as data thresholds are met with clear "unlock" messages'],
  ['V1_6', 'Framing risk', 'Tab name', '"AI Insights" — signals AI-generated summary'],
  ['V1_7', 'CW1', 'Competitor Weakness Radar threshold', 'Show only if gap ≥ 15 points'],
  ['V1_8', 'CW2', 'Competitor Weakness Radar copy', '"Data based on public LLM answers to your tracked prompts."'],
  ['V1_9', 'PR1', 'Prompt Performance Ranking min prompts', '5 tracked prompts + 14 days data each'],
  ['V1_10', 'PR2', 'Prompt Performance Ranking display', 'Top 3 + bottom 3 always. Full list on demand.'],
  ['V1_11', 'LR1', 'LLM Ranking Card display', 'Text bars showing all 5 LLMs sorted with weakest called out'],
  ['V1_12', 'LR2', 'LLM Ranking Card framing', '"Your weakest LLM shows highest lift potential IF this LLM matters to your audience."'],
  ['V15_1', 'V1.5 deferred', 'AI Insights Digest', 'Deferred pending notifications infra'],
  ['V15_2', 'V1.5 deferred', 'Category Baseline', 'Deferred until 5+ customers per vertical'],
  ['V15_3', 'V1.5 deferred', 'Attribution Streak', 'Deferred until Attribution has enough measured tasks'],
], [500, 1500, 2500, 4860]));

children.push(pagebreak());

// 8. STRESS TEST
children.push(h1('8. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Competitors\' scores all similar (mediocre across board)'));
children.push(paraMixed([bold('Problem: '), txt('If tracked competitors don\'t have meaningful gaps, Competitor Weakness Radar surfaces nothing meaningful.')]));
children.push(paraMixed([bold('Fix: '), txt('Only surface weakness if gap ≥ 15 points (matches Cluster 3 biggest-gap threshold). When threshold not met, show "No significant weaknesses detected among tracked competitors this period."')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED.')]));

children.push(h3('Issue 2 — Competitor data feels like spying'));
children.push(paraMixed([bold('Problem: '), txt('Aggregated competitor data could imply we track competitor internals.')]));
children.push(paraMixed([bold('Fix: '), txt('Explicit copy: "Data based on public LLM answers to your tracked prompts." Never any private data.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via honest framing.')]));

children.push(h3('Issue 3 — Standard tier (15 prompts) has limited ranking data'));
children.push(paraMixed([bold('Problem: '), txt('With only 15 prompts, ranking might not be useful in early days.')]));
children.push(paraMixed([bold('Fix: '), txt('Show ranking only if customer has ≥5 tracked prompts with ≥14 days of data each. Otherwise show "Track more prompts to unlock ranking."')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via threshold + placeholder.')]));

children.push(h3('Issue 4 — Warm-up prompts distort ranking'));
children.push(paraMixed([bold('Problem: '), txt('New prompts in first 14 days appear as underperformers because they haven\'t stabilized yet.')]));
children.push(paraMixed([bold('Fix: '), txt('Exclude prompts with <14 days of data from ranking (matches attribution baseline requirement).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via time filter.')]));

children.push(h3('Issue 5 — LLM Ranking Card redundant with LLM Matrix'));
children.push(paraMixed([bold('Problem: '), txt('LLM Matrix already exposes per-LLM data. Are we duplicating?')]));
children.push(paraMixed([bold('Fix: '), txt('Different purposes. LLM Ranking Card = top-line summary insight (what\'s winning/losing at a glance). LLM Matrix = drill-down analytical grid (individual cell scores). Both surface intentionally.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via clear separation.')]));

children.push(h3('Issue 6 — LLM Ranking Card implies customer should focus on weakest LLM'));
children.push(paraMixed([bold('Problem: '), txt('Might suggest "focus on Copilot" but customer might rationally deprioritize it if Copilot doesn\'t matter to their audience.')]));
children.push(paraMixed([bold('Fix: '), txt('Contextual note: "Your weakest LLM shows highest lift potential IF this LLM matters to your audience." Empowers customer judgment.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via balanced framing.')]));

children.push(h3('Issue 7 — All 3 features look empty on day 1 (Standard tier)'));
children.push(paraMixed([bold('Problem: '), txt('New customer sees blank Insights tab. Bad first impression.')]));
children.push(paraMixed([bold('Fix: '), txt('Progressive disclosure: features fade in as data thresholds are met. Show clear "unlock" messages: "Track 5+ prompts and wait 14 days to unlock Prompt Performance Ranking." Turns emptiness into a roadmap.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via progressive disclosure UX.')]));

children.push(h3('Issue 8 — Insights tab could compete with Opportunities tab for user attention'));
children.push(paraMixed([bold('Problem: '), txt('Two separate tabs both showing "AI intelligence" could confuse customers.')]));
children.push(paraMixed([bold('Fix: '), txt('Insights = summary and context (WHAT is happening). Opportunities = actions to take (WHAT TO DO about it). Different purposes documented in tab tooltips.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via role clarity.')]));

children.push(pagebreak());

// 9. Edge Case Matrix
children.push(h1('9. Edge Case Matrix'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['New customer day 1, no data yet', 'All 3 features show "Data will appear after 7-14 days of tracking"'],
  ['Standard tier, <5 tracked prompts', 'Prompt Performance Ranking shows "unlock" message'],
  ['No tracked competitors', 'Competitor Weakness Radar shows "Add competitors to see this insight"'],
  ['Competitors added but <7 days data on them', 'Competitor Weakness Radar shows "Data collecting..."'],
  ['All competitors within 15 points of each other', '"No significant weaknesses detected among tracked competitors"'],
  ['Customer downgrades tier mid-week', 'No impact — data reflects current tier\'s prompts'],
  ['One LLM was down for 3 of last 7 days', 'LLM Ranking Card shows the LLM but with low-confidence tag; uses available data'],
  ['Attribution Tracker has no measured tasks yet', 'Attribution Streak feature not visible (V1.5 anyway)'],
  ['Multi-brand agency user', 'Insights tab shown per-brand (matches Cluster 8 multi-tenancy)'],
], [3500, 5860]));

// 10. Engineering Implementation
children.push(h1('10. Engineering Implementation'));

children.push(h2('10.1 Competitor Weakness Radar Query'));
children.push(...code(
  'def get_competitor_weakness(account_id, brand_id):\n' +
  '    tracked_competitors = db.get_competitors(brand_id)\n' +
  '    results = []\n' +
  '    for competitor in tracked_competitors:\n' +
  '        matrix = get_llm_matrix(account_id, competitor.id)\n' +
  '        if len(matrix) < 5:  # need all 5 LLMs\n' +
  '            continue\n' +
  '        max_cell = max(matrix.values())\n' +
  '        min_cell = min(matrix.values())\n' +
  '        gap = max_cell - min_cell\n' +
  '        if gap >= 15:  # threshold locked\n' +
  '            weakest_llm = min(matrix, key=matrix.get)\n' +
  '            results.append({\n' +
  '                "competitor": competitor.name,\n' +
  '                "weakest_llm": weakest_llm,\n' +
  '                "score": matrix[weakest_llm],\n' +
  '                "gap_vs_best": gap,\n' +
  '                "customer_score_same_llm": get_customer_llm_score(brand_id, weakest_llm),\n' +
  '            })\n' +
  '    return results'
));

children.push(h2('10.2 Prompt Performance Ranking Query'));
children.push(...code(
  'def get_prompt_performance_ranking(account_id, brand_id):\n' +
  '    prompts = db.query("""\n' +
  '        SELECT p.id, p.text, AVG(s.visibility_score) as vis\n' +
  '        FROM prompts p\n' +
  '        JOIN samples s ON s.prompt_id = p.id\n' +
  '        WHERE p.account_id = %s AND p.brand_id = %s\n' +
  '          AND s.sampled_at >= NOW() - INTERVAL \'7 days\'\n' +
  '          AND p.tracked_since <= NOW() - INTERVAL \'14 days\'\n' +
  '        GROUP BY p.id\n' +
  '        ORDER BY vis DESC\n' +
  '    """, account_id, brand_id)\n' +
  '\n' +
  '    if len(prompts) < 5:\n' +
  '        return {"status": "insufficient_data", "message": "Track 5+ prompts to unlock ranking"}\n' +
  '\n' +
  '    return {\n' +
  '        "top_3": prompts[:3],\n' +
  '        "bottom_3": prompts[-3:],\n' +
  '        "full_ranking_available": len(prompts) >= 10,\n' +
  '    }'
));

children.push(h2('10.3 LLM Ranking Card Query'));
children.push(...code(
  'def get_llm_ranking_card(account_id, brand_id):\n' +
  '    matrix = get_llm_matrix(account_id, brand_id)\n' +
  '    if len(matrix) < 5:\n' +
  '        return {"status": "insufficient_data"}\n' +
  '\n' +
  '    ranked = sorted(matrix.items(), key=lambda x: x[1], reverse=True)\n' +
  '    best_llm, best_score = ranked[0]\n' +
  '    weakest_llm, weakest_score = ranked[-1]\n' +
  '    gap = best_score - weakest_score\n' +
  '\n' +
  '    return {\n' +
  '        "ranked_llms": ranked,\n' +
  '        "best_llm": best_llm,\n' +
  '        "weakest_llm": weakest_llm,\n' +
  '        "gap": gap,\n' +
  '        "insight_copy": f"Your weakest LLM shows highest lift potential IF this LLM matters to your audience.",\n' +
  '    }'
));

// 11. V1.5 Upgrade Path
children.push(h1('11. V1.5 Upgrade Path'));
children.push(makeTable([
  ['#', 'V1.5 Upgrade', 'What it ships'],
  ['U1', 'AI Insights Weekly Digest', 'AI-generated weekly recap of what changed. Requires notifications infra.'],
  ['U2', 'Category Baseline Comparison', 'Anonymized peer benchmark. Requires 5+ customers per vertical.'],
  ['U3', 'Attribution Success Streak', 'Streak counter + celebration UI. Requires measured tasks from Attribution.'],
  ['U4', 'Insights personalization', 'Per-role customization: PM vs marketer sees different insights'],
  ['U5', 'Insights export', 'Export insights to PDF/CSV for weekly stakeholder reports'],
  ['U6', 'Insights explanation ("Why is this?")', 'AI-generated explanations for surfaced insights (e.g., "Why is my Copilot score low?")'],
], [500, 3500, 5360]));

// 12. Not in V1 (Parked to V2)
children.push(h1('12. Not in V1 (Parked to V2+)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['Full custom insight builder (customer defines what to track)', 'V2 power-user feature'],
  ['Real-time insight alerts (e.g., Slack push when Competitor drops)', 'V2 — needs notifications + integrations infra'],
  ['ML-based anomaly detection ("Something unusual happened")', 'V2 — requires 3+ months of baseline data'],
  ['Insights sharing / white-label for agencies', 'V2 — agency features get their own cluster later'],
  ['Historical insight trending (see insights over time)', 'V1.5+ — needs longer data horizon'],
  ['Insight subscription (customer picks which insights to see)', 'V1.5+ — after we know which insights users actually value'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('13. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('13.1 BUG — the Insights queries average a column that does not exist (FIX)'));
children.push(paraMixed([bold('Bug: '), txt('Section 10.2/10.3 queries use AVG(s.visibility_score) and treat visibility as a per-sample column. It is NOT — visibility is an AGGREGATE computed from mention_rate + position + coverage over a sample SET. You cannot average it per row.')]));
children.push(...code(
  '# WRONG:\n' +
  'SELECT AVG(s.visibility_score) FROM samples s ...\n' +
  '\n' +
  '# FIXED — compute visibility from the components over the sample set:\n' +
  'SELECT p.id, p.text,\n' +
  '  compute_visibility_from_samples(\n' +
  '    array_agg(s.brand_mentioned),\n' +
  '    array_agg(s.position),\n' +
  '    count(distinct s.llm)\n' +
  '  ) AS visibility\n' +
  'FROM prompts p JOIN samples s ON s.prompt_id = p.id\n' +
  'WHERE ... GROUP BY p.id\n' +
  '# Reuse the SAME visibility function from Cluster 1, not a per-row AVG.'
));

children.push(h2('13.2 Google Analytics (GA4) integration ADDED to V1'));
children.push(makeTable([
  ['Integration', 'Tier', 'What it delivers', 'Cost to us'],
  ['Google Analytics (GA4)', 'V1', '"AI search drove X visits" — traffic attribution', 'Free (customer connects own account, free API)'],
  ['Shopify', 'V1.5', '"AI search drove $X in sales" — revenue attribution', 'Free (OAuth, free API)'],
  ['Google Search Console', 'V1.5', 'Real query data + acts as cost optimizer', 'Free'],
], [2600, 900, 3600, 2260]));
children.push(paraMixed([bold('Note: '), txt('GA4 is cheap to build and a strong "prove ROI" hook, but only delivers value once the customer has AI referral traffic to attribute — thin early. Still worth V1 given low cost.')]));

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
