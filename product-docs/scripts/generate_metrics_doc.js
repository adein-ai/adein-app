// ClerAEO Metrics — Mention Count + Position + W/W Change (DOCX)
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Metrics_DeepDive.docx';
const ASSETS = '/Users/tejsuniverse/Claude Code/ClerAEO/assets';

// ── Helpers ─────────────────────────────────────────────────────────────────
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

// ── Build ───────────────────────────────────────────────────────────────────
const children = [];

// Title
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'Metrics — Mention Count, Position, W/W Change', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · Companion to Visibility spec',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// ── 1. What These Metrics Are ──────────────────────────────────────────────
children.push(h1('1. What These Metrics Are'));
children.push(para(
  'Three metrics that appear in the Industry Ranking table on the dashboard. All three derive from the ' +
  'same underlying sample data captured for the Visibility Score — but presented differently.'
));
children.push(makeTable([
  ['Metric', 'Displays as', 'Location on dashboard', 'Answers question'],
  ['Mention Count', '142', 'Industry Ranking → Mentions column', 'How often does the brand appear?'],
  ['Avg Position', '2.1', 'Industry Ranking → Position column', 'How prominent when it appears?'],
  ['W/W Change', '+2.5%', 'Industry Ranking → Change column + score card', 'Is the brand growing or shrinking?'],
], [2000, 1200, 3200, 2960]));

// ── 2. Shared Foundation ───────────────────────────────────────────────────
children.push(h1('2. Shared Foundation (Same Sample Data)'));
children.push(para(
  'These three metrics reuse the sample collection pipeline documented in Visibility_DeepDive.docx. ' +
  'No new API calls, no new storage.'
));
children.push(...code(
  'From Visibility spec (already locked):\n' +
  '  Sample collection: 2 samples per (prompt × LLM × day)\n' +
  '  Split across 6am + 6pm UTC (captures intraday variance)\n' +
  '  Rolling 7-day window default, 30-day toggle\n' +
  '  Stored in samples table with timestamp\n' +
  '  Aggregation happens at query time (no re-sampling)'
));

children.push(...image('metrics_pipeline.png', 550, 450,
  'Figure 1. How the three metrics derive from the same sample data.'));

children.push(pagebreak());

// ── 3. Mention Count ───────────────────────────────────────────────────────
children.push(h1('3. Mention Count'));
children.push(para('Total count of LLM responses where the brand was mentioned, over the display window.'));

children.push(h2('3.1 Formula'));
children.push(...code(
  'mentions = COUNT(samples\n' +
  '           WHERE brand_mentioned = true\n' +
  '           AND sampled_at >= NOW() - INTERVAL \'7 days\'\n' +
  '           AND account_id = %s\n' +
  '           AND brand_id = %s)\n' +
  '\n' +
  'Optional filters: llm, topic_id (for sub-views like LLM Matrix cells)'
));

children.push(h2('3.2 Difference from Mention Rate'));
children.push(makeTable([
  ['Metric', 'Formula', 'Use', 'Comparable across brands?'],
  ['Mention Count', 'Raw integer', 'Displayed on dashboard', 'No — depends on prompt count'],
  ['Mention Rate', '(mentions / total_samples) × 100', 'Feeds Visibility formula', 'Yes — normalized 0–100'],
], [1800, 3200, 2400, 1960]));

children.push(h2('3.3 Worked Example'));
children.push(...code(
  '7-day window, 15 prompts × 5 LLMs × 2 samples × 7 days = 1,050 samples\n' +
  'Of those, brand mentioned in 142 samples\n' +
  '\n' +
  'Mention Count displayed = 142\n' +
  'Mention Rate (for visibility formula) = (142 / 1050) × 100 = 13.5\n' +
  '\n' +
  'Note: Rate is component of visibility. Count is standalone metric on dashboard.'
));

children.push(h2('3.4 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked Choice'],
  ['Display window', '7-day rolling (matches visibility)'],
  ['Show per-LLM breakdown', 'Yes — on hover over cell'],
  ['Time-window toggle', '7-day / 30-day options in dashboard'],
  ['Number format', 'Integer only (no decimals)'],
], [4000, 5360]));

children.push(pagebreak());

// ── 4. Position Calculation ────────────────────────────────────────────────
children.push(h1('4. Position Calculation'));
children.push(para('Average position when the brand is mentioned. Lower is better (position 1 = mentioned first).'));

children.push(h2('4.1 Formula'));
children.push(...code(
  'avg_position = SUM(position_when_mentioned) / COUNT(mentions_with_position)\n' +
  '\n' +
  'Displayed as decimal with 1 place (e.g., 2.1)\n' +
  'Range: 1.0 (best possible) → theoretically unbounded (practical cap around 10)'
));

children.push(h2('4.2 Difference from Position Quality'));
children.push(makeTable([
  ['Metric', 'Formula', 'Use', 'Range'],
  ['Avg Position', 'MEAN(raw positions)', 'Displayed on dashboard', '1.0 → 10.0+ (lower = better)'],
  ['Position Quality', 'MEAN(100/p) using harmonic decay', 'Feeds Visibility formula', '0 → 100 (higher = better)'],
], [1800, 3200, 2400, 1960]));

children.push(h2('4.3 Position Parsing Logic'));
children.push(para('How do we determine what "position" is for an LLM response? Three main cases:'));

children.push(...image('metrics_position_parsing.png', 550, 400,
  'Figure 2. Position parsing decision tree.'));

children.push(h2('4.4 Rules'));
children.push(makeTable([
  ['Case', 'Rule'],
  ['Ranked list ("1. Brooks 2. Acme 3. Hoka")', 'Use list position number'],
  ['Essay format ("Brooks is great, Acme is strong too")', 'Use order of first mention (Brooks=1, Acme=2)'],
  ['Tied recommendations ("try X, Y, or Z")', 'Assign average of tied positions'],
  ['Brand mentioned multiple times in response', 'Use BEST (lowest) position'],
  ['Brand mentioned but no clear ranking (single mention)', 'Position = 1'],
  ['Brand not mentioned at all', 'Not counted in avg (excluded from denominator)'],
  ['Ambiguous cases', 'V1 = rule-based; V1.5 = LLM-assisted classification'],
], [4400, 4960]));

children.push(h2('4.5 Worked Example'));
children.push(...code(
  '7-day window: Acme mentioned in 142 samples\n' +
  'Position values collected: [1, 2, 3, 2, 1, 4, 2, 3, ...]  (142 numbers)\n' +
  'Sum: 298\n' +
  'Count: 142\n' +
  '\n' +
  'avg_position = 298 / 142 = 2.099... → displayed as 2.1'
));

children.push(h2('4.6 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked Choice'],
  ['Display format', '1 decimal place (e.g., 2.1)'],
  ['Value when no mentions', '"—" (em dash, not 0)'],
  ['Multi-mention same response', 'Best (lowest) position wins'],
  ['Ambiguous parsing (essay/tied)', 'Rule-based fallback in V1; LLM-assisted in V1.5'],
  ['Position cap for outliers', 'No cap — but flag positions > 10 for review'],
], [4000, 5360]));

children.push(pagebreak());

// ── 5. W/W Change ──────────────────────────────────────────────────────────
children.push(h1('5. W/W Change Calculation'));
children.push(para('Percent change in visibility score vs. the previous 7-day window. Shows growth or decline.'));

children.push(h2('5.1 Formula'));
children.push(...code(
  'current_visibility  = visibility_score(brand, window: last 7 days)\n' +
  'previous_visibility = visibility_score(brand, window: 8-14 days ago)\n' +
  '\n' +
  'change_pct = ((current_visibility - previous_visibility) / previous_visibility) × 100\n' +
  '\n' +
  'Requires MINIMUM 14 days of data to compute'
));

children.push(h2('5.2 Why 14 Days'));
children.push(para(
  'W/W means comparing two 7-day windows. That requires 14 total days of history. Daily refresh does not ' +
  'create historical depth — new brands still need to accumulate 14 days before a valid W/W can be shown.'
));

children.push(...image('metrics_ww_timeline.png', 580, 360,
  'Figure 3. When W/W becomes computable. Days 1-13 show "—", Day 14 onward shows full change.'));

children.push(h2('5.3 Display Rules'));
children.push(makeTable([
  ['Data available', 'Visibility score', 'Change column'],
  ['< 3 days', 'Not shown', 'Not shown'],
  ['3–13 days', 'Shown with confidence indicator', '"—" (em dash)'],
  ['≥ 14 days AND |change| ≥ 5%', 'Shown', 'Full % with ↑/↓ arrow'],
  ['≥ 14 days AND |change| < 5%', 'Shown', '"—" or small "flat" indicator'],
  ['previous_visibility = 0', 'Shown', '"—" (divide-by-zero protection)'],
], [2800, 3200, 3360]));

children.push(h2('5.4 Worked Example'));
children.push(...code(
  'Brand: Acme Corp\n' +
  'Days 8-14 (current window):    visibility = 72.5\n' +
  'Days 1-7  (previous window):   visibility = 70.7\n' +
  '\n' +
  'change_pct = ((72.5 - 70.7) / 70.7) × 100\n' +
  '           = (1.8 / 70.7) × 100\n' +
  '           = 2.55\n' +
  '\n' +
  'Display check: |2.55| < 5% → shown as "—" per locked threshold\n' +
  '\n' +
  'BUT if change were 5.2% → displayed as "+5.2% ↑"'
));

children.push(h2('5.5 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked Choice'],
  ['Baseline window', 'Previous 7 days (days 8-14 ago)'],
  ['Minimum data required', '14 days'],
  ['Display threshold', '|change| ≥ 5% to show number'],
  ['Divide-by-zero handling', 'Show "—" not "+∞%"'],
  ['Insufficient data indicator', '"—" (em dash, no badge)'],
  ['Per-component breakdown', 'Available on hover (mention/position/coverage deltas)'],
  ['Arrow direction', '↑ for positive, ↓ for negative'],
], [3800, 5560]));

children.push(pagebreak());

// ── 6. STRESS TEST ─────────────────────────────────────────────────────────
children.push(h1('6. STRESS TEST — Issues Found + Fixes Applied'));
children.push(para('Pressure-tested each metric. 8 real issues surfaced, all resolved.'));

// Mention Count issues
children.push(h2('Mention Count issues'));

children.push(h3('Issue 1 — Count grows with prompt count (misleading comparisons)'));
children.push(paraMixed([bold('Problem: '), txt('Brand tracking 30 prompts naturally has 2x the mentions of one tracking 15 — even if both perform identically on a per-prompt basis.')]));
children.push(paraMixed([bold('Fix: '), txt('Display Mention Count as raw integer. If customer wants normalized comparison, they use the Visibility Score (which uses Mention Rate). Documented explicitly in tooltip.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — clear tooltip differentiation.')]));

children.push(h3('Issue 2 — Same-response duplicate mentions'));
children.push(paraMixed([bold('Problem: '), txt('"Acme is great. Try Acme Pro for running." — mentions Acme twice. Do we count as 2 or 1?')]));
children.push(paraMixed([bold('Fix: '), txt('Count as 1 mention per response. Multiple mentions within a single response do not increase count. Prevents inflation from verbose responses.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — 1 mention per response, regardless of frequency.')]));

// Position issues
children.push(h2('Position issues'));

children.push(h3('Issue 3 — Essay-format position ambiguity'));
children.push(paraMixed([bold('Problem: '), txt('"Brooks is popular, though Acme is my recommendation" — is Acme position 1 (endorsed) or 2 (mentioned second)?')]));
children.push(paraMixed([bold('Fix: '), txt('V1: Use order of first mention. Brooks=1, Acme=2. Simple, deterministic, defensible. V1.5: LLM-assisted classification for cases where recommendation strength differs from mention order.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED for V1 (rule-based).')]));

children.push(h3('Issue 4 — What if brand not mentioned at all in a response'));
children.push(paraMixed([bold('Problem: '), txt('Response returned but brand not present. Should that count as position ∞? Position 999? Excluded?')]));
children.push(paraMixed([bold('Fix: '), txt('EXCLUDE from Position calculation. Avg Position is computed only over mentions. Not-mentioned responses affect Mention Count/Rate, not Position.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — position is a mentions-only metric.')]));

children.push(h3('Issue 5 — Outlier positions skew average'));
children.push(paraMixed([bold('Problem: '), txt('If most mentions are position 1–3 but one is position 15 (long list), the average shifts up meaningfully.')]));
children.push(paraMixed([bold('Fix: '), txt('No hard cap — outliers are real data. But flag any position > 10 in engineering logs for parser review. Consider median instead of mean in V1.5 if outliers become common.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — mean with logging, median in V1.5 if needed.')]));

// W/W Change issues
children.push(h2('W/W Change issues'));

children.push(h3('Issue 6 — Divide by zero (previous_visibility = 0)'));
children.push(paraMixed([bold('Problem: '), txt('If brand had 0 visibility last week and 40 this week, change would be +∞%. Meaningless.')]));
children.push(paraMixed([bold('Fix: '), txt('When previous_visibility = 0, show "—". Do not compute or display any percentage.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED.')]));

children.push(h3('Issue 7 — Statistical significance vs noise'));
children.push(paraMixed([bold('Problem: '), txt('Overall visibility noise is ±3%. Showing "+2.5%" as change is within noise — not statistically meaningful.')]));
children.push(paraMixed([bold('Fix: '), txt('Show change number only if |change| ≥ 5%. Below that, show "—" or a flat neutral indicator. Prevents customers from reading random noise as real movement.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — 5% display threshold.')]));

children.push(h3('Issue 8 — Insufficient history for new brands / competitors'));
children.push(paraMixed([bold('Problem: '), txt('Customer adds new competitor on Monday. By Wednesday, no W/W possible. What do we show?')]));
children.push(paraMixed([bold('Fix: '), txt('Show "—" in Change column until 14 days of data exist. Visibility Score still displays from day 3 with confidence indicator. No "New" badge — em dash is enough.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — em dash pattern for all data-thin cases.')]));

children.push(pagebreak());

// ── 7. Edge Case Matrix ────────────────────────────────────────────────────
children.push(h1('7. Edge Case Matrix'));
children.push(small('Quick reference for engineering across all 3 metrics.'));

children.push(makeTable([
  ['Scenario', 'Metric affected', 'Handling'],
  ['Response returned, brand not mentioned', 'Mention Count = 0 for that sample; excluded from Position', 'Standard case'],
  ['Multiple mentions of brand in one response', 'Count = 1 per response', 'Position = best (lowest)'],
  ['"I don\'t know" or empty response', 'Sample excluded entirely', 'Tracked separately as indeterminate'],
  ['Brand mentioned in essay-style paragraph', 'Position = order of first mention', 'V1.5 uses LLM classification'],
  ['Tied recommendations ("X, Y, or Z")', 'Position = average of tied ranks', ''],
  ['Position > 10 detected', 'Position included but logged for review', 'Consider median in V1.5'],
  ['Brand added today (no history)', 'Mention Count from day 1', 'Position from day 1'],
  ['W/W: < 14 days data', 'Show "—" in change column', 'Visibility score shows from day 3'],
  ['W/W: previous_visibility = 0', 'Show "—"', 'Divide-by-zero protection'],
  ['W/W: |change| < 5%', 'Show "—" or flat indicator', 'Below noise threshold'],
  ['LLM API fails mid-batch', 'Failed sample excluded from all metrics', 'Retry in next cycle'],
  ['Prompt added mid-week', 'Included in Mention Count from day 1', 'W/W for that prompt starts at day 14'],
  ['Alias match ("Acme Inc" for "Acme")', 'Counted as mention if in alias list', 'Case-insensitive'],
], [3200, 3400, 2760]));

// ── 8. Engineering Implementation ──────────────────────────────────────────
children.push(h1('8. Engineering Implementation'));
children.push(para('All three metrics computed at query time from the same samples table. No new pipelines.'));

children.push(...code(
  'def get_industry_ranking_row(brand_id, account_id, window_days=7):\n' +
  '    """Compute all 3 metrics for a brand in one query pass."""\n' +
  '\n' +
  '    # Current 7-day window\n' +
  '    current = db.query("""\n' +
  '        SELECT * FROM samples\n' +
  '        WHERE brand_id = %s AND account_id = %s\n' +
  '        AND sampled_at >= NOW() - INTERVAL \'%s days\'\n' +
  '    """, brand_id, account_id, window_days)\n' +
  '\n' +
  '    # Mention Count\n' +
  '    mention_count = sum(1 for s in current if s.brand_mentioned)\n' +
  '\n' +
  '    # Avg Position\n' +
  '    positions = [s.position for s in current if s.brand_mentioned and s.position]\n' +
  '    avg_position = round(mean(positions), 1) if positions else None\n' +
  '\n' +
  '    # Current Visibility (see Visibility_DeepDive)\n' +
  '    current_visibility = compute_visibility(current)\n' +
  '\n' +
  '    # Check for 14 days of data\n' +
  '    days_of_data = get_days_of_data(brand_id, account_id)\n' +
  '\n' +
  '    if days_of_data < 14:\n' +
  '        change_display = "—"\n' +
  '    else:\n' +
  '        previous = db.query("""\n' +
  '            SELECT * FROM samples\n' +
  '            WHERE brand_id = %s AND account_id = %s\n' +
  '            AND sampled_at >= NOW() - INTERVAL \'14 days\'\n' +
  '            AND sampled_at < NOW() - INTERVAL \'7 days\'\n' +
  '        """, brand_id, account_id)\n' +
  '\n' +
  '        previous_visibility = compute_visibility(previous)\n' +
  '\n' +
  '        if previous_visibility == 0:\n' +
  '            change_display = "—"\n' +
  '        else:\n' +
  '            change_pct = ((current_visibility - previous_visibility) / previous_visibility) * 100\n' +
  '\n' +
  '            if abs(change_pct) < 5:\n' +
  '                change_display = "—"\n' +
  '            else:\n' +
  '                arrow = "↑" if change_pct > 0 else "↓"\n' +
  '                change_display = f"{change_pct:+.1f}% {arrow}"\n' +
  '\n' +
  '    return {\n' +
  '        "mentions": mention_count,\n' +
  '        "position": avg_position if avg_position is not None else "—",\n' +
  '        "change": change_display,\n' +
  '        "visibility": current_visibility,\n' +
  '    }'
));

// ── 9. Locked Decisions Summary ────────────────────────────────────────────
children.push(h1('9. Locked Decisions Summary'));
children.push(para('All decisions for the three metrics. Ready for engineering to build.'));

children.push(makeTable([
  ['#', 'Metric', 'Decision', 'Locked Choice'],
  ['1', 'Mention Count', 'Display format', 'Raw integer'],
  ['2', 'Mention Count', 'Multi-mention same response', 'Count as 1 per response'],
  ['3', 'Mention Count', 'Time window', '7-day rolling (30-day toggle)'],
  ['4', 'Mention Count', 'Per-LLM breakdown', 'Shown on hover'],
  ['5', 'Position', 'Display format', '1 decimal place (e.g., 2.1)'],
  ['6', 'Position', 'Multi-mention same response', 'Best (lowest) position'],
  ['7', 'Position', 'Value when 0 mentions', '"—" (em dash)'],
  ['8', 'Position', 'Essay parsing rule', 'Order of first mention (V1)'],
  ['9', 'Position', 'Position > 10 handling', 'Include but log for review'],
  ['10', 'W/W Change', 'Baseline window', 'Previous 7 days (days 8-14)'],
  ['11', 'W/W Change', 'Minimum data required', '14 days'],
  ['12', 'W/W Change', 'Display threshold', '|change| ≥ 5%'],
  ['13', 'W/W Change', 'Divide-by-zero', 'Show "—"'],
  ['14', 'W/W Change', 'Insufficient data', 'Show "—" (no badge)'],
  ['15', 'W/W Change', 'Per-component breakdown', 'Available on hover'],
], [500, 1800, 2860, 4200]));

// ── 10. Not in V1 ──────────────────────────────────────────────────────────
children.push(h1('10. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Deferred to', 'Why'],
  ['LLM-assisted position classification', 'V1.5', 'Rule-based works for 90% of cases; use LLM for ambiguous 10%'],
  ['Median position (instead of mean)', 'V1.5', 'Only if outliers become common problem'],
  ['30-day / 90-day change display', 'V1.5', '7-day W/W sufficient for launch; longer views need more design'],
  ['Sentiment-weighted mentions', 'V1.5', 'Weight negative mentions differently'],
  ['Volume-weighted metrics', 'V1.5', 'Requires DataForSEO integration ($0.50/brand)'],
  ['Trend forecasting (predicted next week)', 'V2', 'Needs ML model; only after 3 months of data'],
  ['Alerting on significant changes', 'V2', 'Requires notification infrastructure'],
], [3200, 1500, 4660]));

// ── Build ───────────────────────────────────────────────────────────────────
// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. Global changes live in DECISION_LOG.md.'));
children.push(makeTable([
  ['Change', 'Detail'],
  ['V1 = 4 LLMs (Copilot dropped)', 'Mention Count, Position, and W/W Change all compute over 4 LLMs in V1 (ChatGPT, Perplexity, Gemini, Claude). Copilot + 9-LLM set return V1.5. All denominators use the tracked-LLM count dynamically.'],
  ['Perplexity 1 sample/day', 'Fewer Perplexity samples per day slightly widens Perplexity-specific confidence bands. Aggregate metrics unaffected (Perplexity is 1 of 4). W/W absolute-delta guard (>=3 points) already protects low-visibility brands.'],
], [3000, 6360]));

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
