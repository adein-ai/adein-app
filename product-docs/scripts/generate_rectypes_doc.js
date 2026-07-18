// 12 Rec Types (Batched) — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/RecTypes_DeepDive.docx';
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
  children: [new TextRun({ text: '12 Rec Types — Batched Deep-Dive', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · 8 V1 Rec Types + 4 V1.5 Rec Types · All 12 Documented on Same Scale',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'The 12 rec types are the actual actionable recommendations the engine produces. Each has a specific ' +
  'trigger, brief format, "Fixed" definition, and attribution profile. This doc consolidates all 12 in one ' +
  'place — 8 ship in V1, 4 in V1.5. Same design rigor applied to all 12.'
));

children.push(...image('rectypes_categorization.png', 550, 500,
  'Figure 1. All 12 rec types organized by V1 vs V1.5 split.'));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Every rec type shares the same flow: '),
  txt('Gap Detector detects trigger → Opportunity Store scores + dedups → Scorecard displays → Brief Generator writes paragraph brief on user click → Tasks Workflow tracks the customer\'s action → Attribution Tracker measures lift on day-28.'),
]));

children.push(...image('rectypes_triggers.png', 550, 500,
  'Figure 2. Which cluster detects the trigger for each rec type.'));

children.push(pagebreak());

// 3. V1 Rec Types
children.push(h1('3. V1 Rec Types (8)'));

children.push(h2('3.1 Content Gap'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Gap Detector — competitor cited on query where customer has no URL cited'],
  ['Data source', 'Sample citations from Cluster 1'],
  ['Impact score inputs', 'Affected query count × competitor dominance × visibility gap'],
  ['Brief format', 'Paragraph brief: problem statement + target queries + key sections to include + FAQPage schema recommendation'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer publishes new content targeting the query'],
  ['Attribution profile', '28-day lift on affected query visibility'],
  ['Cost per rec', '~$0.009-0.016 (brief generation only)'],
], [2500, 6860]));

children.push(h2('3.2 On-Page Rewrite'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Existing page cited but low position score OR GEO Audit finds structural issues'],
  ['Data source', 'Sample citations + GEO Audit structure scores'],
  ['Impact score inputs', 'Position gap × page traffic weight × opportunity size'],
  ['Brief format', 'Paragraph brief: what to rewrite (intro, H2s, FAQ blocks) with specific wording suggestions'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer updates the specific page with recommended changes'],
  ['Attribution profile', '28-day lift on affected query visibility for that page'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('3.3 Schema Fix'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'GEO Audit dimension score for Schema < 40 on a cited page'],
  ['Data source', 'GEO Audit results from Cluster 5'],
  ['Impact score inputs', 'Page importance × schema completeness gap × LLM citation frequency'],
  ['Brief format', 'Explanatory paragraph + full JSON-LD code block ready to paste'],
  ['Brief token cap', '800 tokens (larger for JSON-LD code)'],
  ['"Fixed" definition', 'Customer adds the JSON-LD schema to their page'],
  ['Attribution profile', '28-day lift on affected query visibility'],
  ['Cost per rec', '~$0.011-0.020 (slightly higher due to token cap)'],
], [2500, 6860]));

children.push(h2('3.4 Freshness/Decay (pulled to V1 from V1.5)'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Gap Detector — W/W visibility drop >= 5% AND |delta| >= 3 points on a prompt'],
  ['Data source', 'Sample data W/W comparison from Cluster 1'],
  ['Impact score inputs', 'Magnitude of drop × affected query count × trending direction'],
  ['Brief format', 'Paragraph brief: identify what likely caused decay + refresh suggestions (new stats, updated dates, competitor response)'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer updates the affected page content'],
  ['Attribution profile', '28-day lift on affected query visibility — recovery signal'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('3.5 Per-LLM Platform-Specific'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'LLM Matrix cell score is >= 15 points below best cell for that brand'],
  ['Data source', 'LLM Matrix from Cluster 3'],
  ['Impact score inputs', 'Gap size × LLM traffic share × prompt importance'],
  ['Brief format', 'Paragraph brief: identifies weak LLM + platform-specific patterns (e.g., "Copilot pulls from Bing more heavily — try adding this to Bing Webmaster Tools")'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer takes platform-specific action (varies by LLM)'],
  ['Attribution profile', '28-day lift on the specific LLM cell score'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('3.6 Prompt Recommendation'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Prompt Discovery Engine finds high-signal candidate NOT in tracked prompts'],
  ['Data source', 'Cluster 7 signal composite (Google Volume + Autocomplete + Trends + Reddit + LLM)'],
  ['Impact score inputs', 'Signal composite score × competitor presence bonus'],
  ['Brief format', 'Paragraph brief: prompt text + signal breakdown + Reddit subreddit rec (if applicable) + why customer should track it'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer adds prompt to tracking'],
  ['Attribution profile', 'None (structural action) — task marked measured immediately on Fixed'],
  ['Cost per rec', '~$0.005 (Haiku brainstorm already in Discovery cost)'],
], [2500, 6860]));

children.push(h2('3.7 Cannibalization Fix (pulled to V1 from V1.5)'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Cannibalization Detector fires (2+ own pages cited for same query OR content overlap >= 0.85)'],
  ['Data source', 'Cluster 5 Cannibalization Detector'],
  ['Impact score inputs', 'Query count affected × combined page authority × overlap severity'],
  ['Brief format', 'Paragraph brief with 3 options: Consolidate (301 redirect), Differentiate (rewrite one page), Dismiss (accept as intentional)'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer chooses Consolidate / Differentiate / Dismiss and takes action'],
  ['Attribution profile', '28-day lift on affected query visibility (only for Consolidate + Differentiate)'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('3.8 Competitor Prompt Mining (pulled to V1 from V1.5)'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Citation reverse-lookup finds competitor cited on prompt where customer is not'],
  ['Data source', 'Cluster 7 Competitor Mining data'],
  ['Impact score inputs', 'Competitor citation strength × query volume signal × strategic value'],
  ['Brief format', 'Paragraph brief: prompt + competitor context ("runnersworld.com wins 4/5 samples") + suggested action (track prompt OR write comparison content)'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer adds prompt to tracking OR publishes competing content'],
  ['Attribution profile', '28-day lift on the mined prompt visibility (once added to tracking)'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(pagebreak());

// 4. V1.5 Rec Types
children.push(h1('4. V1.5 Rec Types (4)'));

children.push(h2('4.1 Reddit/Quora Engage (full standalone)'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'Cluster 10 Forum Monitor detects high-value thread where competitor is mentioned, customer not'],
  ['Data source', 'Cluster 10 (V1.5) Forum Monitor scraping Reddit + Quora'],
  ['Impact score inputs', 'Thread engagement metrics × subreddit authority × competitor visibility in thread'],
  ['Brief format', 'Paragraph brief: specific thread URL + engagement angle + suggested comment framing'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer engages in the thread (comment, reply, mention brand)'],
  ['Attribution profile', 'Requires Reddit/Quora presence tracking (Cluster 10 V1.5 build)'],
  ['Cost per rec', '~$0.009-0.016 (once Cluster 10 ships)'],
], [2500, 6860]));

children.push(h2('4.2 Win-Adjacent Expansion'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'V1.5 — new detector: customer wins prompt A with high visibility, similar prompt B is uncontested'],
  ['Data source', 'Sample data + semantic similarity via embeddings'],
  ['Impact score inputs', 'Adjacent prompt volume × similarity score × competitor absence'],
  ['Brief format', 'Paragraph brief: capitalize on adjacent win — add prompt B to tracking OR create content targeting both'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer adds adjacent prompt OR publishes adjacent content'],
  ['Attribution profile', '28-day lift on newly-tracked adjacent prompt'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('4.3 Intent/Funnel Balance'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'V1.5 — Intent Classifier detects imbalance (e.g., 90% informational prompts, 0% commercial)'],
  ['Data source', 'Intent/Funnel Classifier (deferred to V1.5)'],
  ['Impact score inputs', 'Imbalance magnitude × missing intent type strategic value'],
  ['Brief format', 'Paragraph brief: current intent distribution + suggested prompts for missing intent categories'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer adds prompts covering the missing intent'],
  ['Attribution profile', 'Structural — no lift measurement; task marked measured on Fixed'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(h2('4.4 Negative Prompt Recommendation'));
children.push(makeTable([
  ['Attribute', 'Value'],
  ['Trigger', 'V1.5 — 90-day performance analysis: tracked prompt has < 5% visibility gain, no citation growth'],
  ['Data source', 'Historical sample data across 90 days'],
  ['Impact score inputs', 'Wasted tracking slot value × opportunity cost of alternative prompts'],
  ['Brief format', 'Paragraph brief: explain why prompt is underperforming + suggested replacement prompt'],
  ['Brief token cap', '500 tokens'],
  ['"Fixed" definition', 'Customer removes prompt from tracking (optionally adds replacement)'],
  ['Attribution profile', 'Structural — no lift measurement; task marked measured on Fixed'],
  ['Cost per rec', '~$0.009-0.016'],
], [2500, 6860]));

children.push(pagebreak());

// 5. Worked Example
children.push(h1('5. Worked Example — Acme Multi-Rec-Type Day'));
children.push(...code(
  '=== One busy Monday morning for Acme (Pro tier) ===\n' +
  '\n' +
  'Gap Detector runs after weekend sample window closes.\n' +
  'Discovers 8 opportunities across multiple rec types:\n' +
  '\n' +
  '  Opp #1: Content gap — "best trail running shoes for flat feet"\n' +
  '    runnersworld.com cited in 4/5 samples, Acme in 0/5\n' +
  '    Impact score: 82, Confidence: high\n' +
  '\n' +
  '  Opp #2: On-page rewrite — acmecorp.com/products/pro-5\n' +
  '    Page is cited 2/5 samples, position score low\n' +
  '    Impact score: 68, Confidence: high\n' +
  '\n' +
  '  Opp #3: Schema fix — same page (acmecorp.com/products/pro-5)\n' +
  '    GEO Audit found missing Product schema\n' +
  '    Impact score: 76, Confidence: high\n' +
  '\n' +
  '  Opp #4: Freshness/decay — "trail running shoes 2026"\n' +
  '    W/W visibility drop -7% on this prompt\n' +
  '    Impact score: 54, Confidence: medium\n' +
  '\n' +
  '  Opp #5: Per-LLM specific — Copilot cell at 48 vs ChatGPT 78\n' +
  '    Impact score: 71, Confidence: high\n' +
  '\n' +
  '  Opp #6: Prompt recommendation — "flat feet running arch support"\n' +
  '    New candidate from Prompt Discovery\n' +
  '    Signal: 4/5\n' +
  '\n' +
  '  Opp #7: Cannibalization — acmecorp.com/blog/flat-feet-guide\n' +
  '                          + acmecorp.com/blog/best-flat-feet-shoes\n' +
  '    Both cited for "flat feet running shoes"\n' +
  '    Impact score: 62, Confidence: high\n' +
  '\n' +
  '  Opp #8: Competitor mining — 3 prompts wirecutter.com wins that Acme doesn\'t track\n' +
  '    Impact score: 58, Confidence: medium\n' +
  '\n' +
  'Ranked by (impact × confidence), Pro tier weekly limit = 10 opens.\n' +
  '\n' +
  'User opens top 4 during the day. Marks 3 as shipped.\n' +
  'Attribution jobs queued for day-28.\n' +
  '\n' +
  'Total LLM cost for this batch: ~$0.06 (4 briefs × ~$0.015)\n' +
  'Total attribution jobs pending: 3 (visibility lift measured in 28 days)'
));

children.push(pagebreak());

// 6. Locked Decisions
children.push(h1('6. Locked Decisions Summary'));
children.push(makeTable([
  ['#', 'Category', 'Decision', 'Locked Choice'],
  ['V1', 'Scope', 'V1 rec types', '8: Content gap, On-page rewrite, Schema fix, Freshness/decay, Per-LLM, Prompt rec, Cannibalization fix, Competitor mining'],
  ['V15', 'Scope', 'V1.5 rec types', '4: Reddit/Quora engage, Win-adjacent, Intent/funnel balance, Negative prompt'],
  ['R1', 'Brief', 'Standard token cap', '500 tokens'],
  ['R2', 'Brief', 'Schema fix token cap', '800 tokens (larger for JSON-LD code)'],
  ['R3', 'Brief', 'Model', 'Sonnet 4.6 only (per Cluster 6)'],
  ['R4', 'Attribution', 'Attribution eligible rec types', '6 of 8 V1: Content gap, On-page rewrite, Schema fix, Freshness/decay, Per-LLM, Cannibalization fix (Consolidate/Differentiate only)'],
  ['R5', 'Attribution', 'Structural (no attribution) rec types', '2 of 8 V1: Prompt recommendation, Competitor mining. Marked measured on Fixed.'],
  ['R6', 'Dedup', 'Multi-rec-type on same page', 'Each rec type has separate dedup_key. Multiple scorecards can exist for same page. Ranked by impact.'],
  ['R7', 'Priority', 'Ranking within rec types', 'Uniform: impact_score × confidence_multiplier (per Cluster 4)'],
  ['R8', 'Cannibalization', 'Fixed action', 'User picks Consolidate / Differentiate / Dismiss. Only first two get attribution.'],
  ['R9', 'Regeneration', 'Applies to all rec types', 'Yes — same 1 per week per brief limit'],
  ['R10', 'Prompt rec attribution', 'Task marked measured immediately on Fixed (no 28-day wait)', 'Structural action, not measurable'],
  ['R11', 'Competitor mining attribution', 'Same as Prompt rec — immediate measured on Fixed'],
  ['R12', 'Content gap collides with On-page rewrite', 'Both can co-exist. Content gap suggests new page; On-page rewrite improves existing.'],
  ['R13', 'Schema fix + On-page rewrite same page', 'Schema fix priority higher if both trigger (fixing schema alone often improves rankings)'],
  ['R14', 'Freshness/decay + Per-LLM overlap', 'If drop is on one LLM only → Per-LLM rec fires. If drop is aggregate → Freshness/decay fires.'],
  ['R15', 'Brief regeneration cost variance', 'Schema fix regen slightly more (~$0.03) due to 800-token cap. Others ~$0.02.'],
], [500, 1500, 2800, 4560]));

children.push(pagebreak());

// 7. STRESS TEST
children.push(h1('7. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Same underlying issue triggers multiple rec types simultaneously'));
children.push(paraMixed([bold('Problem: '), txt('A poor-performing page could trigger Content gap + On-page rewrite + Schema fix + Freshness/decay simultaneously. Customer sees 4 scorecards for the same page. Feels spammy.')]));
children.push(paraMixed([bold('Fix: '), txt('Each rec type has a distinct dedup_key. Opportunity Store keeps them separate — because each requires a DIFFERENT action. On-page rewrite fixes structure; Schema fix adds schema; Freshness updates content; Content gap creates a new page. All 4 can be legitimately needed. Ranking (impact × confidence) surfaces them in priority order — customer opens what matters first.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — this is by design, not a bug.')]));

children.push(h3('Issue 2 — Cannibalization Consolidate conflicts with On-page rewrite on same page'));
children.push(paraMixed([bold('Problem: '), txt('Cannibalization says "301 redirect page A to page B." On-page rewrite says "rewrite page A." Conflicting actions on same page.')]));
children.push(paraMixed([bold('Fix: '), txt('Conflict resolver from Cluster 4 kicks in. When both scorecards exist for same page, Cannibalization has higher priority (structural fix supersedes content fix). Only Cannibalization scorecard shows. If customer Dismisses Cannibalization, On-page rewrite surfaces in next cycle.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via conflict resolver hierarchy.')]));

children.push(h3('Issue 3 — Brief format collisions'));
children.push(paraMixed([bold('Problem: '), txt('Schema fix has 800-token cap (needs JSON-LD code). Other rec types 500 tokens. What if Content gap brief needs code examples too?')]));
children.push(paraMixed([bold('Fix: '), txt('Locked: only Schema fix gets 800 tokens. All others 500. If a Content gap brief tries to include code examples, it will hit the cap and truncate — the truncation guard (from Cluster 6) auto-retries once uncapped. In practice, other rec types don\'t need code blocks.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via existing truncation guard.')]));

children.push(h3('Issue 4 — Prompt recommendation vs Competitor prompt mining overlap'));
children.push(paraMixed([bold('Problem: '), txt('Both suggest new prompts to track. Do they compete for scorecard slots?')]));
children.push(paraMixed([bold('Fix: '), txt('Both surface as separate rec types with their own scorecards. Dedup at candidate-level: if same prompt comes from both sources, competitor-mined version wins (higher signal — real citation evidence). Prompt recommendation dedup_key excludes competitor-mined prompts for that day.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via source-priority dedup.')]));

children.push(h3('Issue 5 — "Fixed" definition ambiguity across rec types'));
children.push(paraMixed([bold('Problem: '), txt('For Prompt recommendation, Fixed = prompt added. For Content gap, Fixed = article published. Very different actions.')]));
children.push(paraMixed([bold('Fix: '), txt('Each rec type has its own "Fixed" definition (documented in per-rec-type tables in Sections 3 and 4). UI shows rec-type-specific action verb on the button: "Add to tracking" for Prompt rec, "Mark as published" for Content gap, etc.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via context-aware button labels.')]));

children.push(h3('Issue 6 — Cannibalization redirect invalidates future opportunities on redirected page'));
children.push(paraMixed([bold('Problem: '), txt('User Cannibalization Fixed = 301 redirect page A to page B. Now all future Content gap / On-page rewrite / Schema fix opportunities on page A become irrelevant (page A no longer serves content).')]));
children.push(paraMixed([bold('Fix: '), txt('When Cannibalization Fixed with Consolidate action, mark affected_url = "REDIRECTED_TO_" + destination_url in the opportunity. Gap Detector filters out redirected URLs from future scans. Existing opportunities for that URL auto-archive.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via redirect-aware filtering.')]));

children.push(h3('Issue 7 — Freshness/decay attribution signal noise'));
children.push(paraMixed([bold('Problem: '), txt('Point of Freshness rec is "did the refresh help." If ships and 28 days later visibility drops AGAIN, we see negative attribution. But the refresh was the right action — decay just continued.')]));
children.push(paraMixed([bold('Fix: '), txt('Freshness attribution uses "relative to counterfactual" framing in UI copy: "Refresh action resulted in +3% vs continued decay trajectory of -8%." V1 shows just the delta; V1.5 could compute counterfactual estimate. UI copy makes clear: "Content decay is a normal pattern — even holding steady after a decline is a win."')]));
children.push(paraMixed([bold('Status: '), txt('DOCUMENTED as V1 limitation, V1.5 counterfactual computation.')]));

children.push(h3('Issue 8 — Rec type prioritization when tier limit hit'));
children.push(paraMixed([bold('Problem: '), txt('Standard shows 3/week. Which of the 8 V1 rec types shows first? Just impact score, or rec-type hierarchy?')]));
children.push(paraMixed([bold('Fix: '), txt('No rec-type hierarchy. Pure impact_score × confidence ranking (uniform). Rationale: an On-page rewrite scoring 85 is more valuable than a Content gap scoring 60, regardless of type. Users would resent artificial prioritization.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — no artificial rec-type hierarchy.')]));

children.push(h3('Issue 9 — Brief cost variance across rec types'));
children.push(paraMixed([bold('Problem: '), txt('Schema fix costs ~$0.02 (800 tokens), Prompt recommendation ~$0.005 (Haiku brainstorm). 4x cost variance.')]));
children.push(paraMixed([bold('Fix: '), txt('Cost variance is fine — the aggregate stays within our monthly per-brand budget (~$0.35-0.50/brand as computed in Cluster 6). Cost cap enforcement (Final_Fixes) provides safety net if anything runs away.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — variance within budget.')]));

children.push(h3('Issue 10 — Regeneration semantics differ by rec type'));
children.push(paraMixed([bold('Problem: '), txt('Regenerate on Schema fix means new JSON-LD; on Cannibalization means different consolidation strategy; on Prompt recommendation means... same prompt? Different framing?')]));
children.push(paraMixed([bold('Fix: '), txt('Universal regeneration hint: "Rewrite this brief with different structure or emphasis." Sonnet interprets the hint per rec type. Schema fix will produce alternative JSON-LD interpretation. Prompt recommendation will reframe the pitch. Cannibalization will emphasize a different consolidation option.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via universal regeneration hint.')]));

children.push(h3('Issue 11 — Multi-tenancy issues in prompt-level rec types'));
children.push(paraMixed([bold('Problem: '), txt('Prompt recommendation could suggest same prompt to multiple accounts. Attribution snapshot might see cross-account signals.')]));
children.push(paraMixed([bold('Fix: '), txt('All snapshots filtered by account_id + brand_id (inherited from multi-tenancy foundation, per Final_Fixes and Cluster 8). Cross-account data impossible by RLS policy.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — inherited from foundation.')]));

children.push(h3('Issue 12 — Attribution ambiguity when rec types target same prompt in overlapping windows'));
children.push(paraMixed([bold('Problem: '), txt('User ships Content gap task for prompt X on day 0. Ships On-page rewrite task for a related page (also affecting prompt X) on day 5. Both tasks measure attribution at day 28 and day 33 respectively. Overlapping impact on prompt X.')]));
children.push(paraMixed([bold('Fix: '), txt('Per Cluster 8 attribution decision A7 (last-shipped wins for prompt window). First task attribution runs at day 28 with clean snapshot. Second task attribution runs at day 33 but attribution result flag shows: "Overlapping action shipped 5 days into window — attribution may reflect combined effect."')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via overlap detection + attribution flag.')]));

children.push(pagebreak());

// 8. Edge Case Matrix
children.push(h1('8. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering across all 12 rec types.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Content gap + On-page rewrite on same query but different pages', 'Both can co-exist; Content gap suggests NEW page, On-page rewrite improves EXISTING'],
  ['Schema fix + On-page rewrite on same page', 'Schema fix priority higher; On-page rewrite waits until schema Fixed'],
  ['Cannibalization Consolidate then other rec types on same URL', 'Redirected URL filtered from future scans, old opportunities auto-archive'],
  ['Prompt recommendation for prompt already in Prompt Discovery UI', 'Deduped — prompt only surfaces in ONE place per week'],
  ['Freshness/decay + Per-LLM specific — drop on one LLM only', 'Per-LLM rec type wins; Freshness/decay excluded when Per-LLM triggers'],
  ['Cannibalization "Dismiss" chosen', 'Task status → measured (structural); no attribution snapshot; pair added to dismissed_pairs table'],
  ['Competitor prompt mining fires but customer has 0 tracked competitors', 'Rec type skipped; Prompt Discovery still runs on other sources'],
  ['Brief token cap hit and truncation retry also hits cap', 'Rare — accept partial brief, log for review, offer regeneration button'],
  ['Multiple rec types for same brand consume brief cost quickly', 'Cost cap enforcement (Final_Fixes) — cost cap check before every brief gen'],
  ['V1.5 rec type triggers in V1 (edge case: someone enables in code)', 'Feature flag guards — V1.5 rec types cannot fire in V1 environment'],
  ['Regeneration hint doesn\'t make sense for structural rec types (Prompt rec)', 'For Prompt rec, regen produces alternative framing (why this prompt matters) — same underlying prompt suggestion'],
  ['Rec type creates opportunity but Gap Detector re-runs before user sees it', 'Dedup logic kicks in — same opportunity gets same dedup_key, deduped at Opportunity Store'],
], [3500, 5860]));

children.push(pagebreak());

// 9. Engineering Implementation
children.push(h1('9. Engineering Implementation'));

children.push(h2('9.1 Rec Type Registry'));
children.push(...code(
  'REC_TYPES = {\n' +
  '    \'content_gap\': {\n' +
  '        \'name\': \'Content gap\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'gap_detector.citation_gap\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as published\',\n' +
  '    },\n' +
  '    \'on_page_rewrite\': {\n' +
  '        \'name\': \'On-page rewrite\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'gap_detector.position_gap\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as updated\',\n' +
  '    },\n' +
  '    \'schema_fix\': {\n' +
  '        \'name\': \'Schema fix\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'geo_audit.schema_dimension\',\n' +
  '        \'brief_token_cap\': 800,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as added\',\n' +
  '    },\n' +
  '    \'freshness_decay\': {\n' +
  '        \'name\': \'Freshness/decay\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'gap_detector.freshness_gap\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as refreshed\',\n' +
  '    },\n' +
  '    \'per_llm_specific\': {\n' +
  '        \'name\': \'Per-LLM platform-specific\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'gap_detector.llm_matrix_gap\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as done\',\n' +
  '    },\n' +
  '    \'prompt_recommendation\': {\n' +
  '        \'name\': \'Prompt recommendation\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'prompt_discovery.candidate\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': False,\n' +
  '        \'fixed_action_label\': \'Add to tracking\',\n' +
  '    },\n' +
  '    \'cannibalization_fix\': {\n' +
  '        \'name\': \'Cannibalization fix\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'geo_audit.cannibalization\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': True,\n' +
  '        \'fixed_action_label\': \'Mark as resolved\',\n' +
  '        \'conflict_priority\': 10,  # higher than on_page_rewrite\n' +
  '    },\n' +
  '    \'competitor_mining\': {\n' +
  '        \'name\': \'Competitor prompt mining\',\n' +
  '        \'v1\': True,\n' +
  '        \'trigger_source\': \'prompt_discovery.competitor_citation\',\n' +
  '        \'brief_token_cap\': 500,\n' +
  '        \'attribution_eligible\': False,\n' +
  '        \'fixed_action_label\': \'Add to tracking\',\n' +
  '    },\n' +
  '    # V1.5 types below\n' +
  '    \'reddit_engage\': {\'name\': \'Reddit/Quora engage\', \'v1\': False, ...},\n' +
  '    \'win_adjacent\': {\'name\': \'Win-adjacent expansion\', \'v1\': False, ...},\n' +
  '    \'intent_balance\': {\'name\': \'Intent/funnel balance\', \'v1\': False, ...},\n' +
  '    \'negative_prompt\': {\'name\': \'Negative prompt\', \'v1\': False, ...},\n' +
  '}'
));

children.push(h2('9.2 Feature Flag Guards'));
children.push(...code(
  'def get_active_rec_types(environment):\n' +
  '    """Only V1 rec types active in V1 environment."""\n' +
  '    if environment == \'v1\':\n' +
  '        return {k: v for k, v in REC_TYPES.items() if v[\'v1\'] is True}\n' +
  '    return REC_TYPES  # V1.5+ enables all\n' +
  '\n' +
  '\n' +
  'def run_gap_detection(account_id, brand_id, environment=\'v1\'):\n' +
  '    active_types = get_active_rec_types(environment)\n' +
  '    for rec_type_key, rec_config in active_types.items():\n' +
  '        # Only runs detectors for enabled rec types\n' +
  '        run_detector_for_rec_type(account_id, brand_id, rec_type_key)'
));

children.push(h2('9.3 Conflict Resolution (Cannibalization > On-page rewrite)'));
children.push(...code(
  'def resolve_conflicts(opportunities):\n' +
  '    """When multiple rec types target same URL/prompt, priority resolves."""\n' +
  '    grouped = group_by_target(opportunities)\n' +
  '    resolved = []\n' +
  '\n' +
  '    for target, opps in grouped.items():\n' +
  '        if len(opps) == 1:\n' +
  '            resolved.append(opps[0])\n' +
  '            continue\n' +
  '\n' +
  '        # Sort by conflict_priority (higher wins)\n' +
  '        priorities = [(o, REC_TYPES[o.rec_type].get(\'conflict_priority\', 0))\n' +
  '                       for o in opps]\n' +
  '        priorities.sort(key=lambda x: x[1], reverse=True)\n' +
  '\n' +
  '        # Highest priority wins; others hidden until it resolves\n' +
  '        winner = priorities[0][0]\n' +
  '        losers = [p[0] for p in priorities[1:]]\n' +
  '\n' +
  '        winner.status = \'detected\'\n' +
  '        for loser in losers:\n' +
  '            loser.status = \'hidden_by_conflict\'\n' +
  '            loser.hidden_by_opportunity_id = winner.id\n' +
  '\n' +
  '        resolved.extend([winner] + losers)\n' +
  '\n' +
  '    return resolved'
));

children.push(pagebreak());

// 10. V1.5 Upgrade Path
children.push(h1('10. V1.5 Upgrade Path'));
children.push(makeTable([
  ['#', 'V1.5 Upgrade', 'What it does'],
  ['U1', '4 V1.5 rec types ship', 'Reddit/Quora engage, Win-adjacent, Intent/funnel balance, Negative prompt'],
  ['U2', 'Intent/Funnel Classifier ships (unlocks Intent balance rec type)', 'LLM-based classifier tags each tracked prompt with intent (informational/commercial/comparison/etc.) and funnel stage. Enables Intent balance rec.'],
  ['U3', 'Forum Monitor cluster ships (unlocks Reddit engage full)', 'Cluster 10 delivers full Reddit + Quora scraping, thread monitoring, competitor mention detection.'],
  ['U4', 'Win-adjacent detector', 'New detector using semantic similarity to find prompts adjacent to customer\'s existing wins.'],
  ['U5', '90-day performance analysis for Negative prompt', 'Historical analysis of tracked prompt performance to identify candidates for removal.'],
  ['U6', 'Counterfactual attribution for Freshness/decay', 'Compute expected decay trajectory vs actual — attribution reflects "how much better than doing nothing"'],
  ['U7', 'Confidence intervals on attribution results', 'Per Cluster 8 V1.5 upgrade — applies uniformly across all rec types'],
], [500, 3500, 5360]));

// 11. Not in V1 (Parked)
children.push(h1('11. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['4 V1.5 rec types (as listed in Section 4)', 'Require additional infrastructure or performance data'],
  ['Custom rec types (customer-defined SQL triggers)', 'V2 — power-user feature'],
  ['ML-based ranking (replaces impact × confidence)', 'V1.5+ after 3 months of accept/reject data'],
  ['Bulk brief regeneration (regenerate all briefs at once)', 'V1 = one at a time; bulk V1.5'],
  ['Rec type A/B testing (different brief formats per rec type)', 'V2 — needs feedback data'],
  ['Attribution comparison across rec types (which rec type produces most lift)', 'V1.5+ once we have 3 months of measured tasks'],
  ['Rec type disabling per customer (customer says "no more Freshness recs")', 'V1.5 — feature flags exist infra-wise, UI deferred'],
  ['Rec type dependency chains (Schema fix → then run Freshness check)', 'V2 — orchestrated workflow'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('12. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));
children.push(makeTable([
  ['#', 'Change', 'Detail'],
  ['1', 'Per-LLM rec now covers 4 LLMs in V1 (Copilot dropped)', 'Copilot has no API. V1 per-LLM recs target ChatGPT, Perplexity, Gemini, Claude. Copilot + the 9-LLM set return in V1.5.'],
  ['2', 'Per-LLM rec is Pro+ only (NOT Standard)', 'Standard capped recommender gets only Content gap, On-page rewrite, Schema fix. Per-LLM (our best differentiator) stays a Pro upgrade driver.'],
  ['3', 'Freshness/decay rec CANNOT fire for first 14 days', 'It depends on W/W visibility change, which needs 14 days of data (M13). Gap Detector runs from day 3, but Freshness stays silent until day 14. Document in UI so it is not mistaken for a bug.'],
  ['4', 'Schema-fix + On-page-rewrite recs depend on GEO Audit data', 'These trigger off audit results, but audits are on-demand. FIX: onboarding auto-runs the first GEO Audit (see GEOAudit doc 13.1) so these recs are not empty at launch.'],
  ['5', 'Impact-score normalization applies to all rec types', 'The 0-1 query_factor normalization (RecEngineCore 12.1) fixes ranking across every rec type — prevents "most prompts wins."'],
], [500, 3500, 5360]));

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
