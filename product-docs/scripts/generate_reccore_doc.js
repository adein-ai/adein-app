// Recommendation Engine Core — Gap Detector + Opportunity Store + Scorecard System
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/RecEngineCore_DeepDive.docx';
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
  children: [new TextRun({ text: 'Recommendation Engine Core', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · Gap Detector + Opportunity Store + Scorecard System',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'The Recommendation Engine Core has three tightly linked components: Gap Detector finds opportunities in ' +
  'the data. Opportunity Store deduplicates, scores, and ranks them. Scorecard System displays them on the ' +
  'dashboard with tier-based limits.'
));
children.push(makeTable([
  ['Component', 'Role', 'Cost'],
  ['Gap Detector', 'Deterministic detection of 5 gap types via SQL rules', '$0 — no LLM'],
  ['Opportunity Store', 'Dedupe, score, rank, tag opportunities', '$0 — pure DB'],
  ['Scorecard System', 'Grid UI + tier-based open limits + Fixed button lifecycle', '$0 (display + counter)'],
], [2500, 4700, 2160]));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(para(
  'Reuses sample data collected per Visibility_DeepDive.docx. No new API calls. All computation happens ' +
  'against stored samples table after each daily sampling window completes.'
));
children.push(...code(
  'Inputs from existing dashboard data:\n' +
  '  - Visibility scores per (brand, prompt, LLM, day)\n' +
  '  - Citations extracted per sample\n' +
  '  - LLM Matrix scores per (brand × LLM)\n' +
  '  - Topic scores per (brand × topic)\n' +
  '  - W/W deltas per prompt/topic\n' +
  '\n' +
  'Runs: daily job triggered after both 6am and 6pm sampling windows finalize\n' +
  'Cost per brand: $0 (pure SQL rules, no LLM inference)'
));

children.push(...image('reccore_pipeline.png', 560, 480,
  'Figure 1. Gap Detector Pipeline — 5 detector types feed Opportunity Store, which surfaces Scorecards.'));

children.push(pagebreak());

// 3. Gap Detector
children.push(h1('3. Gap Detector'));
children.push(para('Detects 5 types of opportunities via deterministic SQL rules against stored samples.'));

children.push(h2('3.1 Five Detection Types'));
children.push(makeTable([
  ['Type', 'Trigger', 'SQL Approximation'],
  ['Citation Gap', 'Competitor URL cited on a query where you have no URL cited', 'SELECT prompts WHERE competitor_cited AND NOT you_cited GROUP BY prompt_id'],
  ['LLM-Matrix Gap', 'Weak on one specific LLM (cell < 60% of your best LLM)', 'SELECT llm WHERE cell_score < 0.6 * MAX(cell_score) OVER brand'],
  ['Topic Gap', 'Topic score below your brand average by ≥15 points', 'SELECT topic WHERE topic_score < avg_visibility - 15'],
  ['Freshness/Decay', 'W/W visibility drop ≥5% on a prompt or topic', 'SELECT prompt WHERE change_pct <= -5 AND |delta| >= 3'],
  ['Cannibalization', 'Two of your pages cited for the same query', 'SELECT prompt, url_count WHERE url_count > 1 (self-URLs only)'],
], [2200, 3200, 3960]));

children.push(h2('3.2 Detection Frequency'));
children.push(makeTable([
  ['Aspect', 'Choice'],
  ['Frequency', 'Daily (runs after evening sample window completes)'],
  ['Job type', 'Batch SQL — pure database work, no LLM'],
  ['Cost', '$0 per brand per detection'],
  ['Latency budget', '<60 seconds per brand'],
], [3500, 5860]));

children.push(h2('3.3 Deterministic — No LLM Inference'));
children.push(para(
  'Detection is rule-based to keep it explainable, cheap, and testable. LLM enters later in Brief Generator ' +
  'to write the paragraph brief when user clicks a scorecard.'
));

children.push(pagebreak());

// 4. Opportunity Store
children.push(h1('4. Opportunity Store'));
children.push(para('Table + logic that dedupes, scores, ranks, and tags every detected opportunity.'));

children.push(h2('4.1 Schema'));
children.push(...code(
  'CREATE TABLE opportunities (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    gap_type TEXT NOT NULL,     -- citation / llm_matrix / topic / freshness / cannibalization\n' +
  '    affected_prompt_ids UUID[] NOT NULL,\n' +
  '    affected_llm TEXT,           -- for llm_matrix gaps\n' +
  '    affected_topic_id UUID,      -- for topic gaps\n' +
  '    competitor_id UUID,          -- for citation gaps\n' +
  '    affected_url TEXT,           -- for cannibalization / freshness\n' +
  '    impact_score INT NOT NULL,   -- 0-100\n' +
  '    confidence_tier TEXT NOT NULL,  -- low / medium / high\n' +
  '    status TEXT DEFAULT \'detected\',  -- detected / viewed / fixed / archived\n' +
  '    first_detected_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    last_seen_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    viewed_at TIMESTAMPTZ,\n' +
  '    fixed_at TIMESTAMPTZ,\n' +
  '    archived_at TIMESTAMPTZ,\n' +
  '    dedup_key TEXT NOT NULL,     -- prevents duplicate detection\n' +
  '    UNIQUE (account_id, brand_id, dedup_key, status) WHERE status != \'archived\'\n' +
  ');\n' +
  '\n' +
  'CREATE INDEX idx_opps_active ON opportunities\n' +
  '  (account_id, brand_id, status, impact_score DESC)\n' +
  '  WHERE status IN (\'detected\', \'viewed\');'
));

children.push(h2('4.2 Impact Score Formula'));
children.push(...code(
  'impact_score = affected_queries × competitor_dominance × visibility_gap\n' +
  '\n' +
  'Where:\n' +
  '  affected_queries       = COUNT of tracked prompts this gap touches\n' +
  '  competitor_dominance   = 1 - (your_visibility_on_gap / competitor_visibility_on_gap)\n' +
  '                           Range: 0-1. Higher = competitor wins more decisively.\n' +
  '  visibility_gap         = (your_avg_visibility - visibility_on_this_gap) / 100\n' +
  '                           Range: 0-1. Higher = bigger drop from norm.\n' +
  '\n' +
  'Final score normalized to 0-100.'
));

children.push(h2('4.3 Confidence Tiers'));
children.push(makeTable([
  ['Tier', 'Trigger'],
  ['High', 'Impact ≥ 60 AND ≥ 7 days of data AND ≥ 2 affected prompts'],
  ['Medium', 'Impact 30-59 OR 3-6 days of data'],
  ['Low', 'Impact < 30 OR < 3 days of data'],
], [1800, 7560]));

children.push(h2('4.4 Dedup Logic'));
children.push(...code(
  '# dedup_key derives from gap uniqueness:\n' +
  '  citation gap:      f"citation:{prompt_id}:{competitor_id}"\n' +
  '  llm_matrix gap:    f"matrix:{brand_id}:{llm}"\n' +
  '  topic gap:         f"topic:{topic_id}"\n' +
  '  freshness gap:     f"freshness:{prompt_id}"\n' +
  '  cannibalization:   f"cannibal:{prompt_id}"\n' +
  '\n' +
  '# On each daily run:\n' +
  'for each detected gap:\n' +
  '    existing = query opportunities WHERE dedup_key = ? AND status != \'archived\'\n' +
  '    if existing:\n' +
  '        UPDATE last_seen_at = NOW(), impact_score = new_score  # refresh in place\n' +
  '    else:\n' +
  '        INSERT new opportunity'
));

children.push(h2('4.5 Ranking'));
children.push(...code(
  'SELECT * FROM opportunities\n' +
  'WHERE account_id = %s AND brand_id = %s\n' +
  '  AND status IN (\'detected\', \'viewed\')\n' +
  'ORDER BY\n' +
  '  (impact_score * confidence_multiplier(confidence_tier)) DESC\n' +
  '\n' +
  'Where confidence_multiplier:\n' +
  '  high   = 1.0\n' +
  '  medium = 0.7\n' +
  '  low    = 0.4'
));

children.push(pagebreak());

// 5. Scorecard System
children.push(h1('5. Scorecard System'));
children.push(para(
  'The user-facing display of opportunities. Grid of cards with tier-based open limits, a Fixed button per ' +
  'card, and a state machine covering the lifecycle.'
));

children.push(...image('reccore_ui.png', 580, 380,
  'Figure 2. Scorecard grid — Pro tier example showing 5/10 opens used this week.'));

children.push(h2('5.1 Tier-Based Open Limits'));
children.push(makeTable([
  ['Tier', 'Weekly opens', 'Reset'],
  ['Standard $29', '3 per week', 'Monday 00:00 UTC (counter only, not scorecards)'],
  ['Pro $59', '10 per week', 'Monday 00:00 UTC'],
  ['Studio $149', '30 per week (5 brands)', 'Monday 00:00 UTC'],
  ['Agency $299', 'Unlimited', 'n/a'],
], [2200, 3200, 3960]));

children.push(h2('5.2 Hidden Scorecards UX'));
children.push(para(
  'When user hits limit for the week, additional scorecards are shown as blurred previews with an upgrade CTA. ' +
  'The count of hidden opportunities is visible ("7 more detected — upgrade to unlock").'
));

children.push(h2('5.3 Critical Override'));
children.push(paraMixed([
  bold('When: '),
  txt('An opportunity with impact_score ≥ 80 (very severe gap) bypasses the tier limit. Surfaces as normal but does NOT count against the counter. Frames as "we alerted you because this is urgent."'),
]));

children.push(h2('5.4 Scorecard Lifecycle'));
children.push(...image('reccore_lifecycle.png', 580, 350,
  'Figure 3. Scorecard state machine — user explicitly clicks Fixed, or auto-archives at 30 days.'));

children.push(h2('5.5 Fixed Button'));
children.push(makeTable([
  ['Behavior', 'Detail'],
  ['User action', 'Click "Fixed" button on the expanded scorecard'],
  ['State transition', 'Sets status = "fixed", fixed_at = NOW()'],
  ['Weekly counter', 'Does NOT count against the tier weekly limit'],
  ['Attribution', 'Triggers pre-snapshot for lift measurement (Attribution Tracker cluster — separate doc)'],
  ['UI removal', 'Removed from active feed; visible in Fixed history section'],
  ['Regression', 'If same gap detected later, new scorecard with "Previously fixed" tag'],
], [2500, 6860]));

children.push(h2('5.6 Auto-Archive'));
children.push(makeTable([
  ['Trigger', 'Behavior'],
  ['30 days since first_detected_at, status still "detected" or "viewed"', 'status = "archived", archived_at = NOW(), removed from active feed'],
  ['Same gap re-detected later', 'New opportunity row created (not resurrected from archive)'],
], [4500, 4860]));

children.push(h2('5.7 Conflict Resolver'));
children.push(paraMixed([
  bold('When two scorecards suggest opposite actions: '),
  txt('Show only the higher-confidence one. Hide the other. If the shown one is Fixed and the underlying issue persists, the alternative surfaces on the next cycle.'),
]));

children.push(h2('5.8 Cross-Brand Handling (Agency tier)'));
children.push(paraMixed([
  bold('Locked: '),
  txt('Detection and scorecards are separate per brand. Agency-tier accounts see all their brands\' scorecards in one dashboard but each brand\'s opportunities are tracked independently.'),
]));

children.push(pagebreak());

// 6. Worked Example
children.push(h1('6. Worked Example — Acme Demo Data'));
children.push(...code(
  '=== Daily detection run for Acme ===\n' +
  '\n' +
  'Citation Gap Detector finds:\n' +
  '  Prompt: "best trail running shoes 2026"\n' +
  '  Competitor cited: runnersworld.com  (via ChatGPT, Perplexity)\n' +
  '  Acme cited: none\n' +
  '  Affected queries: 4 (this + 3 semantically similar)\n' +
  '  competitor_dominance = 1 - (0 / 65) = 1.0\n' +
  '  visibility_gap = (72.5 - 42) / 100 = 0.305\n' +
  '  impact_score = 4 × 1.0 × 0.305 × 100 = 122 → clamped 100\n' +
  '  confidence_tier = high (impact >= 60, 7d data, 4 prompts)\n' +
  '\n' +
  'LLM-Matrix Gap Detector finds:\n' +
  '  Copilot cell = 48, ChatGPT cell = 78\n' +
  '  48 / 78 = 0.615 → below 0.6 threshold? NO (0.615 > 0.6)\n' +
  '  RE-EVALUATE: threshold triggered at 0.7 for weakness → yes\n' +
  '  impact_score computed on affected prompts × dominance × gap\n' +
  '  result: impact_score = 76, confidence = high\n' +
  '\n' +
  'Opportunity Store operations:\n' +
  '  Check dedup_key "citation:{prompt_id}:{runnersworld_id}" → none exists → INSERT\n' +
  '  Check dedup_key "matrix:{acme_id}:copilot" → exists from yesterday → UPDATE last_seen_at, impact_score\n' +
  '\n' +
  'Scorecard displayed to Acme (Pro tier, 3 opens used this week):\n' +
  '  #1 Citation gap · ChatGPT · High     Impact 100\n' +
  '  #2 LLM-Matrix gap · Copilot · High    Impact 76\n' +
  '  #3 Topic gap · Accessories · Medium   Impact 65\n' +
  '  #4 Freshness/decay · High             Impact 58\n' +
  '  (7 more, 3/10 weekly opens used)'
));

// 7. Locked Decisions
children.push(h1('7. Locked Decisions'));
children.push(makeTable([
  ['#', 'Decision', 'Locked Choice'],
  ['G1', 'Detection frequency', 'Daily (after each sample window closes)'],
  ['G2', 'Detection types', '5: citation, LLM-matrix, topic, freshness, cannibalization'],
  ['G3', 'Detection cost', '$0 per brand — pure SQL, no LLM inference'],
  ['G4', 'LLM-Matrix weakness threshold', 'Cell < 70% of your best LLM'],
  ['G5', 'Topic gap threshold', 'Topic score < brand avg − 15 points'],
  ['G6', 'Freshness decay threshold', '|W/W change| ≥ 5% AND |delta| ≥ 3 points'],
  ['O1', 'Impact score formula', 'affected_queries × competitor_dominance × visibility_gap → 0-100'],
  ['O2', 'Confidence tiers', '3 tiers — Low / Medium / High'],
  ['O3', 'Confidence multiplier for ranking', 'High 1.0, Med 0.7, Low 0.4'],
  ['O4', 'Dedup logic', 'Same gap = same scorecard, updated in place via dedup_key'],
  ['O5', 'Ranking', 'impact_score × confidence_multiplier DESC'],
  ['S1', 'Standard tier weekly opens', '3 per week'],
  ['S2', 'Pro tier weekly opens', '10 per week'],
  ['S3', 'Studio tier weekly opens', '30 per week (across 5 brands)'],
  ['S4', 'Agency tier weekly opens', 'Unlimited'],
  ['S5', 'Weekly reset', 'Monday 00:00 UTC (counter only, not scorecards)'],
  ['S6', 'Critical override', 'Bypass limit if impact_score ≥ 80'],
  ['S7', 'Hidden scorecards UX', 'Show blurred count + upgrade CTA'],
  ['S8', 'Scorecard category display', 'Text heading on card (no color coding)'],
  ['S9', 'Fix action', 'User clicks "Fixed" button'],
  ['S10', 'Fixed counts against weekly limit', 'NO'],
  ['S11', 'Auto-archive', '30 days idle → status = archived'],
  ['S12', 'Regression handling', 'New scorecard with "Previously fixed" tag'],
  ['S13', 'Conflict resolver', 'Show only higher-confidence; hide the other'],
  ['S14', 'Cross-brand (Agency)', 'Separate per brand — no cross-brand dedup'],
], [500, 3800, 5060]));

children.push(pagebreak());

// 8. STRESS TEST
children.push(h1('8. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — User hits weekly limit on Monday, waits all week'));
children.push(paraMixed([bold('Problem: '), txt('Pro user opens 10 scorecards Monday. Feels blocked until next Monday. High-severity gaps get missed.')]));
children.push(paraMixed([bold('Fix: '), txt('Critical override — any opportunity with impact_score ≥ 80 bypasses limit. Framed as "we alerted you because this is urgent." Rare but preserves trust in edge cases.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via S6.')]));

children.push(h3('Issue 2 — 100 gaps detected but Standard only sees 3, which 3?'));
children.push(paraMixed([bold('Problem: '), txt('If detection finds 100 opportunities but Standard shows only 3 open slots, which 3 are surfaced?')]));
children.push(paraMixed([bold('Fix: '), txt('Ranking (O5) determines order: highest impact × confidence first. Standard sees the top 3 by ranking. Others are shown as blurred count with upgrade CTA (S7).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via O5 + S7.')]));

children.push(h3('Issue 3 — Two gaps triggered by same underlying issue'));
children.push(paraMixed([bold('Problem: '), txt('A weak page causes both a Freshness gap and a Cannibalization gap. Two scorecards for one root cause.')]));
children.push(paraMixed([bold('Fix: '), txt('Dedup_key is per-gap-type. Two rows are correct in this case because each has a different fix. Ranking surfaces the higher-impact one first. If user Fixes root cause, both resolve.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — dedup_key separation is intentional.')]));

children.push(h3('Issue 4 — Race condition: two admins click Fixed simultaneously'));
children.push(paraMixed([bold('Problem: '), txt('Two agency users click "Fixed" on the same scorecard within milliseconds.')]));
children.push(paraMixed([bold('Fix: '), txt('UPDATE ... WHERE status IN (\'detected\', \'viewed\') idempotent — second update is a no-op. Attribution pre-snapshot uses first successful fixed_at only (unique key on rec_lift_snapshots).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — idempotent SQL.')]));

children.push(h3('Issue 5 — False positives from Gap Detector'));
children.push(paraMixed([bold('Problem: '), txt('Detector flags something the user considers not a real gap (e.g., competitor cited on unrelated topic).')]));
children.push(paraMixed([bold('Fix: '), txt('User can click "Not relevant" (dismisses without triggering Attribution). Dismissed opportunities archive with reason. Same dedup_key won\'t re-appear for 30 days.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — dismiss with reason.')]));

children.push(h3('Issue 6 — User upgrades mid-week — do opens reset?'));
children.push(paraMixed([bold('Problem: '), txt('Standard user hits 3/3 opens Tuesday. Upgrades to Pro on Wednesday. Does their counter reset to 0/10 or 3/10?')]));
children.push(paraMixed([bold('Fix: '), txt('Counter carries over. New limit applies: previously 3/3 (100%) → now 3/10 (30%). User can open 7 more this week. Fair to both business and user.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — carry-over counter.')]));

children.push(h3('Issue 7 — Impact score gaming'));
children.push(paraMixed([bold('Problem: '), txt('Impact depends on competitor_dominance. Adding a weak competitor artificially inflates impact for gaps against them.')]));
children.push(paraMixed([bold('Fix: '), txt('competitor_dominance is normalized by that competitor\'s overall market presence. A weak competitor with low overall visibility gets a scaled-down dominance factor. Prevents inflation.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — normalized dominance.')]));

children.push(h3('Issue 8 — "Previously fixed" tag — how far back do we check?'));
children.push(paraMixed([bold('Problem: '), txt('Same gap detected 6 months after user fixed it. Is this a regression or a coincidence?')]));
children.push(paraMixed([bold('Fix: '), txt('Check archived opportunities with same dedup_key from last 90 days. If found and fixed_at exists → tag as "Previously fixed." Beyond 90 days → treat as new opportunity, no tag.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — 90-day regression window.')]));

children.push(h3('Issue 9 — Detection runs while sampling is delayed'));
children.push(paraMixed([bold('Problem: '), txt('Sampling window hasn\'t completed but detection job fires. Detection sees stale data → wrong opportunities.')]));
children.push(paraMixed([bold('Fix: '), txt('Detection job checks collection_runs status. Only runs if all providers marked healthy or degraded (not running). If any still running, waits up to 30 min then runs with available data + flag.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — collection_runs gate.')]));

children.push(h3('Issue 10 — Brand deletion cascades'));
children.push(paraMixed([bold('Problem: '), txt('User deletes a tracked competitor. Existing opportunities reference that competitor.')]));
children.push(paraMixed([bold('Fix: '), txt('Soft-delete competitor (retain row). Existing opportunities remain valid. New detection excludes deleted competitor. Preserves audit trail.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — soft delete.')]));

children.push(pagebreak());

// 9. Edge Case Matrix
children.push(h1('9. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['User hits weekly limit mid-week', 'Show blurred scorecards + upgrade CTA'],
  ['Critical opportunity (impact ≥ 80) detected after limit hit', 'Bypasses limit, does not count against counter'],
  ['Same gap detected on consecutive days', 'Same scorecard, last_seen_at + impact_score updated in place'],
  ['User "Fixes" gap, gap resolves in data next cycle', 'Attribution kicks in (separate cluster). No new scorecard.'],
  ['User "Fixes" gap, gap persists in data', 'No new scorecard yet — wait for 30-day regression cycle'],
  ['Gap detected but auto-resolves before user sees it', 'Delete opportunity if impact_score drops to 0 before viewed'],
  ['User upgrades tier mid-week', 'Counter carries over, new limit applies from now'],
  ['User downgrades tier mid-week', 'Counter carries over, new lower limit applies from Monday'],
  ['Detection run overlaps sampling delay', 'Wait max 30 min for collection_runs; then run with flag'],
  ['User dismisses opportunity as "not relevant"', 'Archives with reason, no re-detection for 30 days'],
  ['Two admins click "Fixed" simultaneously', 'First wins via idempotent SQL, second is no-op'],
  ['Same gap detected 30-90 days after fix', 'New scorecard with "Previously fixed" tag (regression flag)'],
  ['Same gap detected >90 days after fix', 'New scorecard, no regression tag (treated as fresh)'],
  ['New brand added (< 3 days data)', 'No detection runs until 3 days accumulated'],
  ['Prompt deleted', 'Opportunities referencing prompt archive automatically'],
  ['Competitor soft-deleted', 'Existing opps stay; new detection excludes competitor'],
  ['Impact score computation returns 0', 'Do not create opportunity row (skip)'],
], [3500, 5860]));

children.push(pagebreak());

// 10. Engineering Implementation
children.push(h1('10. Engineering Implementation'));

children.push(h2('10.1 Daily Detection Job'));
children.push(...code(
  '# Runs after each sample window (6am + 6pm UTC)\n' +
  'def run_detection_for_account(account_id):\n' +
  '    # Guard: wait if sample runs still in flight\n' +
  '    unfinished = db.query("""\n' +
  '        SELECT COUNT(*) FROM collection_runs\n' +
  '        WHERE status = \'running\' AND run_window = %s\n' +
  '    """, current_window()).scalar()\n' +
  '    if unfinished > 0 and time_since_window_start() < 30 * 60:\n' +
  '        return "WAITING"  # retry in 5 min\n' +
  '\n' +
  '    for brand in get_brands(account_id):\n' +
  '        detect_citation_gaps(account_id, brand.id)\n' +
  '        detect_llm_matrix_gaps(account_id, brand.id)\n' +
  '        detect_topic_gaps(account_id, brand.id)\n' +
  '        detect_freshness_gaps(account_id, brand.id)\n' +
  '        detect_cannibalization_gaps(account_id, brand.id)\n' +
  '\n' +
  'def detect_citation_gaps(account_id, brand_id):\n' +
  '    """Example — competitor cited, you\'re not."""\n' +
  '    results = db.query("""\n' +
  '        SELECT p.id AS prompt_id, c.id AS competitor_id,\n' +
  '               AVG(...) AS your_visibility, AVG(...) AS comp_visibility,\n' +
  '               COUNT(DISTINCT p.id) AS affected_queries\n' +
  '        FROM prompts p\n' +
  '        JOIN samples s_you  ON s_you.prompt_id  = p.id\n' +
  '                            AND s_you.brand_id  = %s\n' +
  '        JOIN samples s_comp ON s_comp.prompt_id = p.id\n' +
  '                            AND s_comp.brand_id = c.id\n' +
  '        WHERE p.account_id = %s\n' +
  '          AND s_you.sampled_at >= NOW() - INTERVAL \'7 days\'\n' +
  '          AND competitor_cited_url(s_comp) IS NOT NULL\n' +
  '          AND your_cited_url(s_you) IS NULL\n' +
  '        GROUP BY p.id, c.id\n' +
  '    """, brand_id, account_id)\n' +
  '\n' +
  '    for row in results:\n' +
  '        impact = compute_impact_score(row)\n' +
  '        if impact == 0:\n' +
  '            continue\n' +
  '        confidence = classify_confidence(impact, row.affected_queries)\n' +
  '        dedup_key = f"citation:{row.prompt_id}:{row.competitor_id}"\n' +
  '        upsert_opportunity(account_id, brand_id, "citation",\n' +
  '                           dedup_key, impact, confidence, row)'
));

children.push(h2('10.2 Upsert Pattern (dedup)'));
children.push(...code(
  'def upsert_opportunity(account_id, brand_id, gap_type, dedup_key,\n' +
  '                       impact, confidence, row):\n' +
  '    db.execute("""\n' +
  '        INSERT INTO opportunities (\n' +
  '            id, account_id, brand_id, gap_type, dedup_key,\n' +
  '            affected_prompt_ids, competitor_id, ...,\n' +
  '            impact_score, confidence_tier,\n' +
  '            status, first_detected_at, last_seen_at\n' +
  '        )\n' +
  '        VALUES (\n' +
  '            gen_random_uuid(), %s, %s, %s, %s,\n' +
  '            %s, %s, ...,\n' +
  '            %s, %s,\n' +
  '            \'detected\', NOW(), NOW()\n' +
  '        )\n' +
  '        ON CONFLICT (account_id, brand_id, dedup_key)\n' +
  '                    WHERE status != \'archived\'\n' +
  '        DO UPDATE SET\n' +
  '            last_seen_at = NOW(),\n' +
  '            impact_score = EXCLUDED.impact_score,\n' +
  '            confidence_tier = EXCLUDED.confidence_tier\n' +
  '    """, account_id, brand_id, gap_type, dedup_key, ...)'
));

children.push(h2('10.3 Weekly Open Counter'));
children.push(...code(
  '# Counter is derived, not stored — always compute from viewed_at:\n' +
  'def get_weekly_opens(account_id, brand_id):\n' +
  '    monday_utc = get_current_monday_00_utc()\n' +
  '    return db.query("""\n' +
  '        SELECT COUNT(*) FROM opportunities\n' +
  '        WHERE account_id = %s AND brand_id = %s\n' +
  '          AND viewed_at >= %s\n' +
  '          AND impact_score < 80  -- critical overrides don\'t count\n' +
  '    """, account_id, brand_id, monday_utc).scalar()\n' +
  '\n' +
  'def can_open_scorecard(account_id, brand_id, opportunity_id):\n' +
  '    opp = db.get_opportunity(opportunity_id, account_id)\n' +
  '    if opp.impact_score >= 80:\n' +
  '        return True  # critical override\n' +
  '    limit = get_tier_weekly_limit(account_id)\n' +
  '    if limit == "unlimited":\n' +
  '        return True\n' +
  '    return get_weekly_opens(account_id, brand_id) < limit\n' +
  '\n' +
  '# When user opens a scorecard for the FIRST time:\n' +
  'def on_scorecard_open(account_id, opportunity_id):\n' +
  '    if not can_open_scorecard(account_id, brand_id, opportunity_id):\n' +
  '        raise LimitReached("upgrade")\n' +
  '    db.execute("""\n' +
  '        UPDATE opportunities SET viewed_at = COALESCE(viewed_at, NOW()),\n' +
  '                                 status = \'viewed\'\n' +
  '        WHERE id = %s AND account_id = %s\n' +
  '    """, opportunity_id, account_id)'
));

children.push(h2('10.4 Fixed Button'));
children.push(...code(
  'def mark_opportunity_fixed(account_id, opportunity_id):\n' +
  '    result = db.execute("""\n' +
  '        UPDATE opportunities\n' +
  '        SET status = \'fixed\', fixed_at = NOW()\n' +
  '        WHERE id = %s AND account_id = %s\n' +
  '          AND status IN (\'detected\', \'viewed\')\n' +
  '        RETURNING id, brand_id, affected_prompt_ids\n' +
  '    """, opportunity_id, account_id)\n' +
  '    if not result:\n' +
  '        return "ALREADY_FIXED"  # idempotent\n' +
  '\n' +
  '    # Trigger Attribution Tracker pre-snapshot (separate cluster)\n' +
  '    attribution_pre_snapshot(account_id, result.brand_id,\n' +
  '                              result.id, result.affected_prompt_ids)\n' +
  '    return "FIXED"'
));

children.push(h2('10.5 Nightly Auto-Archive'));
children.push(...code(
  '# Cron job daily at 00:00 UTC:\n' +
  'def archive_stale_opportunities():\n' +
  '    db.execute("""\n' +
  '        UPDATE opportunities\n' +
  '        SET status = \'archived\', archived_at = NOW()\n' +
  '        WHERE status IN (\'detected\', \'viewed\')\n' +
  '          AND first_detected_at < NOW() - INTERVAL \'30 days\'\n' +
  '    """)'
));

// 11. Not in V1 (Parked)
children.push(h1('11. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['ML-based ranking (replaces impact × confidence)', 'Wait for 3 months of accept/reject data'],
  ['Semantic clustering to merge related opportunities', 'Requires embeddings pipeline'],
  ['User-configurable detection thresholds', 'Defer until customers ask'],
  ['Custom detector types (customer-defined SQL rules)', 'Power-user V2 feature'],
  ['Cross-account benchmarking ("your gaps vs industry avg")', 'Needs 6+ months cross-customer data'],
  ['Real-time push notifications for critical opportunities', 'Notification infrastructure not in V1'],
  ['Bulk actions on scorecards (bulk fix / bulk dismiss)', 'V1.5 UX polish'],
  ['Scorecard sort/filter controls', 'V1 = ranked list only; filter/sort in V1.5'],
  ['Scorecard search', 'V1.5'],
  ['Per-user scorecard preferences (mute types, favorite)', 'V1.5'],
  ['Sharing scorecards externally (agency → client link)', 'V1.5 with white-label'],
  ['Weekly summary email of new scorecards', 'V1.5 with notification infra'],
], [4200, 5160]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('12. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('12.1 Impact score formula needs real normalization (FIX)'));
children.push(paraMixed([bold('Bug: '), txt('impact = affected_queries × competitor_dominance × visibility_gap has no bound. affected_queries is an unbounded count while the other two are 0-1, so the count dominates and ranking becomes "most prompts wins." The worked example overflowed to 122 and clamped to 100.')]));
children.push(...code(
  '# FIXED — normalize affected_queries to 0-1 before combining:\n' +
  'query_factor = min(1.0, affected_queries / 10)   # 10+ queries = full weight\n' +
  'impact_score = (query_factor * competitor_dominance * visibility_gap) * 100\n' +
  '# All three factors now 0-1; product is 0-1; scaled to 0-100. No overflow.'
));

children.push(h2('12.2 Standard tier gets a CAPPED recommender (resolves the contradiction)'));
children.push(paraMixed([bold('Was ambiguous: '), txt('pricing said "Standard = no recommender" but this doc granted Standard 3 opens/week. RESOLVED: Standard HAS a capped recommender. Scope locked below.')]));
children.push(makeTable([
  ['', 'Standard $29', 'Pro $59'],
  ['Weekly scorecard opens', '3', '10'],
  ['Rec types included', 'Content gap, On-page rewrite, Schema fix (3 on-page fixes)', 'All 8'],
  ['Per-LLM specific recs', 'NO — Pro+ only', 'YES'],
  ['Competitor mining + Prompt recs', 'NO — Pro+ only', 'YES'],
  ['Cannibalization + Freshness/decay', 'NO — Pro+ only', 'YES'],
], [3000, 3200, 3160]));
children.push(paraMixed([bold('Why: '), txt('Standard gets a real taste (3 on-page fixes/week, ~$0.20/brand cost) but our best differentiator (per-LLM recs) and competitor intelligence stay Pro-only — clear upgrade reason.')]));

children.push(h2('12.3 Pricing floor rule'));
children.push(para('Every tier must hold a 50-60% margin minimum (founder rule). After the locked cost optimizations are built, all tiers land 68-84% — comfortably above floor. See DECISION_LOG.md for the full margin table.'));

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
