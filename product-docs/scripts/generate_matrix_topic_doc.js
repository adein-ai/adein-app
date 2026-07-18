// ClerAEO LLM Matrix + Topic Visibility (DOCX)
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/MatrixTopic_DeepDive.docx';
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

// ── Build ───────────────────────────────────────────────────────────────────
const children = [];

// Title
children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'LLM Matrix + Topic Visibility', font: 'Arial', size: 36, bold: true })],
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
  'Two dashboard views that answer different diagnostic questions using the same visibility formula. ' +
  'Both filter the underlying sample data — LLM Matrix filters by platform, Topic Visibility filters by topic tag.'
));
children.push(makeTable([
  ['View', 'Displays as', 'Answers question'],
  ['LLM Matrix', 'Grid: brands (rows) × 5 LLMs (columns), each cell = visibility score', '"Which LLM is my weakest spot?"'],
  ['Topic Visibility', 'Horizontal bar list: topic name + prompt count + score', '"Which content area needs work?"'],
], [2500, 4600, 2260]));

// ── 2. Shared Foundation ───────────────────────────────────────────────────
children.push(h1('2. Shared Foundation'));
children.push(para(
  'Both metrics reuse the visibility formula and sample collection pipeline from Visibility_DeepDive.docx. ' +
  'No new API calls, no new storage.'
));
children.push(...code(
  'From Visibility spec (locked):\n' +
  '  Formula: (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)\n' +
  '  Position decay: harmonic (100/p)\n' +
  '  Sampling: 2 samples per (prompt × LLM × day)\n' +
  '  Window: 7-day rolling (30-day toggle)\n' +
  '\n' +
  'LLM Matrix + Topic Visibility apply additional filters to the same formula.'
));

children.push(...image('matrix_topic_pipeline.png', 560, 420,
  'Figure 1. Both metrics filter the same sample data, apply the same formula.'));

children.push(pagebreak());

// ── 3. LLM Matrix ──────────────────────────────────────────────────────────
children.push(h1('3. LLM Matrix'));
children.push(para('Per-platform visibility scores displayed in a grid — one score per (brand × LLM) combination.'));

children.push(h2('3.1 Formula'));
children.push(...code(
  'For each brand × each LLM:\n' +
  '  filtered_samples = samples WHERE brand_id = X AND llm = Y AND time_window\n' +
  '  cell_score = compute_visibility(filtered_samples)\n' +
  '\n' +
  'Sample size per cell: 15 prompts × 1 LLM × 2 samples × 7 days = 210 samples\n' +
  'Aggregate noise per cell: ±5%\n' +
  '\n' +
  'Sample size per (prompt × LLM) sub-cell: 14 samples → ±25% noise\n' +
  '(Sub-cell view deferred to V1.5)'
));

children.push(h2('3.2 Layout & Behavior'));
children.push(...image('matrix_layout.png', 580, 300,
  'Figure 2. LLM Matrix layout with mockup data. Bold border marks biggest gap on your row.'));

children.push(h2('3.3 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked Choice'],
  ['Empty cell (brand never appears on that LLM)', '"—" (em dash)'],
  ['Empty cell (data-thin, new brand < 3 days)', '"Collecting..." with subtle grey background'],
  ['Empty cell (LLM API failure)', 'Greyed cell + tooltip "Data unavailable"'],
  ['Sample size minimum to show number', '≥ 50 samples in cell'],
  ['Sort order — brands (rows)', 'By overall visibility ↓ (yours pinned near top with "YOU" badge)'],
  ['Sort order — LLMs (columns)', 'Fixed alphabetical (predictable across visits)'],
  ['W/W change per cell', 'On hover only (avoids clutter)'],
  ['Cell trend micro-sparkline', 'V1.5 (not in initial launch)'],
  ['Biggest-gap highlight', 'Bold border on the lowest cell in YOUR row, only if gap ≥ 15 points'],
  ['Heat-shading', 'Subtle grayscale (dark = weaker, light = stronger) — no red/green colors'],
], [4300, 5060]));

children.push(h2('3.4 Worked Example (Acme demo data)'));
children.push(...code(
  'Acme Corp row:\n' +
  '  ChatGPT    Perplexity  Gemini  Claude  Copilot\n' +
  '  78         65          52      71      48\n' +
  '\n' +
  'Analysis: Copilot at 48 is the biggest gap (bold border applied — gap of 30 vs ChatGPT).\n' +
  'Compare to RivalBrand:\n' +
  '  ChatGPT    Perplexity  Gemini  Claude  Copilot\n' +
  '  81         76          68      72      73\n' +
  '\n' +
  'Actionable insight: Copilot pulls from Bing index — submit content to Bing Webmaster Tools.'
));

children.push(pagebreak());

// ── 4. Topic Visibility ────────────────────────────────────────────────────
children.push(h1('4. Topic Visibility'));
children.push(para('Per-topic visibility scores. Groups tracked prompts by customer-defined topic tags.'));

children.push(h2('4.1 Formula'));
children.push(...code(
  'For each topic:\n' +
  '  topic_prompts = prompts WHERE topic_id = X\n' +
  '  filtered_samples = samples WHERE prompt_id IN topic_prompts AND time_window\n' +
  '  topic_score = compute_visibility(filtered_samples)\n' +
  '\n' +
  'Sample size example (Footwear, 14 prompts):\n' +
  '  14 × 5 LLMs × 2 samples × 7 days = 980 samples → ±3% noise\n' +
  '\n' +
  'Sample size example (small topic, 3 prompts):\n' +
  '  3 × 5 × 2 × 7 = 210 samples → ±5% noise (still OK at topic aggregate)\n' +
  '\n' +
  'Topics with fewer than 3 prompts are hidden (too noisy to be useful).'
));

children.push(h2('4.2 Layout & Behavior'));
children.push(...image('topic_layout.png', 580, 300,
  'Figure 3. Topic Visibility layout with mockup data.'));

children.push(h2('4.3 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked Choice'],
  ['Who defines topics', 'Customer manual at V1'],
  ['Auto-suggest topics at onboarding', 'Yes — Claude offers groupings from customer\'s prompt list'],
  ['Minimum prompts per topic to display', '≥ 3 prompts'],
  ['Prompt-topic relationship', 'One topic per prompt in V1 (multi-tag deferred to V1.5)'],
  ['Untagged prompts', 'Bucket as "Untagged" topic, shown at bottom with grey background'],
  ['Sort order', 'By score DESCENDING (best first) — with toggle for ASCENDING (worst first)'],
  ['Competitor topic comparison', 'On hover in V1 — shows competitor scores side-by-side'],
  ['Topic W/W change', 'On hover in V1'],
  ['Topic renaming', 'V1: rename affects display only; historical data keyed on topic_id'],
  ['Topic × LLM cross-filter', 'Available but flagged low-confidence if sample size < 50'],
  ['Topic count limit', 'No hard limit V1; UX may cluster overflow at 20+ topics'],
], [4200, 5160]));

children.push(h2('4.4 Worked Example (Acme demo data)'));
children.push(...code(
  'Topics for Acme:\n' +
  '  Footwear · Running shoes    14 prompts  → 82\n' +
  '  Apparel · Performance wear   9 prompts  → 71\n' +
  '  Accessories · Hydration      6 prompts  → 58\n' +
  '  Untagged                     3 prompts  → 45 (grey — needs tagging)\n' +
  '\n' +
  'Analysis: Accessories is weakest. On hover:\n' +
  '  RivalBrand on Accessories: 71 (leads by 13 points)\n' +
  '  W/W change on Accessories: −4% ↓\n' +
  '  Actionable: audit accessory pages for schema + content depth'
));

children.push(pagebreak());

// ── 5. STRESS TEST ─────────────────────────────────────────────────────────
children.push(h1('5. STRESS TEST — Issues Found + Fixes Applied'));
children.push(para('Pressure-tested both metrics. 10 real issues surfaced.'));

// LLM Matrix issues
children.push(h2('LLM Matrix issues'));

children.push(h3('Issue 1 — Empty cell semantics are ambiguous'));
children.push(paraMixed([bold('Problem: '), txt('An empty cell could mean: brand never mentioned, LLM API failed, or brand added too recently. Same visual = different meanings = customer confusion.')]));
children.push(paraMixed([bold('Fix: '), txt('Three distinct display states — "—" (never mentioned), "Collecting..." (< 3 days data), greyed with tooltip (API failure). All differentiable at a glance.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — 3 explicit display states.')]));

children.push(h3('Issue 2 — Biggest-gap highlight can mislead when all cells are similar'));
children.push(paraMixed([bold('Problem: '), txt('If all cells are 70-75, the "biggest gap" is only 5 points — not meaningful. But we\'d still highlight it, drawing eye to noise.')]));
children.push(paraMixed([bold('Fix: '), txt('Apply bold-border highlight only if gap ≥ 15 points from your best cell. Below that, no highlight (nothing to fix urgently).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — threshold-based highlighting.')]));

children.push(h3('Issue 3 — W/W hover shows "—" for most cells (below 5% threshold)'));
children.push(paraMixed([bold('Problem: '), txt('W/W change display threshold is |change| ≥ 5% (from Metrics doc). Most weekly changes are 1-3%. Hover would show "—" 80% of the time. Feels broken.')]));
children.push(paraMixed([bold('Fix: '), txt('Hover instead shows: "Current: 78 · Previous 7d: 76 · Change: below significance threshold". Transparent about why no number is shown.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — explanatory tooltip.')]));

children.push(h3('Issue 4 — Adding a 6th LLM in future breaks the layout'));
children.push(paraMixed([bold('Problem: '), txt('Grid designed for 5 columns. If Meta AI or Grok added later, historical data and UI both need migration.')]));
children.push(paraMixed([bold('Fix: '), txt('Store llm as string identifier in samples table (already planned). UI iterates over active LLM list dynamically. V1.5+ adding LLMs = data migration only, no schema change.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — schema is future-proof.')]));

// Topic Visibility issues
children.push(h2('Topic Visibility issues'));

children.push(h3('Issue 5 — Small topics with only 1-2 prompts are meaningless'));
children.push(paraMixed([bold('Problem: '), txt('If customer creates topic with 1 prompt, that topic\'s visibility score has ±38% noise per prompt-LLM sub-cell — useless.')]));
children.push(paraMixed([bold('Fix: '), txt('Hide topics with < 3 prompts from display. Show a small "Add more prompts to this topic to unlock" indicator in topic management UI.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — hidden with explainer.')]));

children.push(h3('Issue 6 — One topic per prompt loses signal'));
children.push(paraMixed([bold('Problem: '), txt('"Best running shoes for flat feet" is both "Footwear" and "Foot Health" — forcing single tag drops one dimension.')]));
children.push(paraMixed([bold('Fix: '), txt('V1: single topic (simpler, forces prioritization). V1.5: multi-tag with primary/secondary. Explicitly document limitation.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — V1 limitation, V1.5 addresses.')]));

children.push(h3('Issue 7 — "Untagged" bucket can dominate if most prompts unclassified'));
children.push(paraMixed([bold('Problem: '), txt('If customer only tags 3 of 15 prompts, "Untagged" has 12 prompts and dominates the display. Feature feels broken.')]));
children.push(paraMixed([bold('Fix: '), txt('Show "Untagged" at BOTTOM with distinct grey styling + label "(Not yet grouped)". Nudge: at onboarding, use Claude auto-suggest to tag all prompts up-front.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — visual differentiation + onboarding nudge.')]));

children.push(h3('Issue 8 — Sort order: descending (best first) hides weak topics'));
children.push(paraMixed([bold('Problem: '), txt('Customer wants to spot problems fast. Best-first sort buries the worst topic at the bottom of scroll.')]));
children.push(paraMixed([bold('Fix: '), txt('Default = descending (best first, celebratory framing for demos). Provide a one-click sort toggle to reverse (worst first, action-oriented framing).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — with toggle.')]));

children.push(h3('Issue 9 — Auto-suggested topics might be generic or useless'));
children.push(paraMixed([bold('Problem: '), txt('Claude might suggest "Sports" or "Health" as topics — too broad to be useful. Customer accepts them because they\'re there.')]));
children.push(paraMixed([bold('Fix: '), txt('Auto-suggestions require customer approval per topic (checkbox). Show why: "3 prompts about X, Y, Z suggested as Topic \'Foot Care\'". Customer can accept, edit name, or reject.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — approval workflow.')]));

children.push(h3('Issue 10 — Competitor topic comparison assumes shared topic tags'));
children.push(paraMixed([bold('Problem: '), txt('If competitor has different tracked prompts, they might not map to "Footwear". Comparison could be misleading or empty.')]));
children.push(paraMixed([bold('Fix: '), txt('Match competitors on TRACKED PROMPT overlap within topic. If < 3 shared prompts, hover shows "Insufficient overlap for comparison". Suggest adding shared prompts.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — overlap-based comparison.')]));

children.push(pagebreak());

// ── 6. Edge Case Matrix ────────────────────────────────────────────────────
children.push(h1('6. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'View affected', 'Handling'],
  ['Brand never appears on one LLM (0 mentions)', 'LLM Matrix', 'Show "—" (not 0)'],
  ['Brand added < 3 days ago', 'Both', 'Show "Collecting..." with grey background'],
  ['LLM API failed during collection', 'LLM Matrix', 'Grey cell + tooltip "Data unavailable"'],
  ['Cell sample size < 50', 'LLM Matrix', 'Show "—" (not enough data)'],
  ['All cells in row within 5 points', 'LLM Matrix', 'No biggest-gap highlight (nothing urgent)'],
  ['New topic created with 0-2 prompts', 'Topic Visibility', 'Hidden from display; shown in topic-management UI'],
  ['All prompts untagged', 'Topic Visibility', 'Show only "Untagged" bucket + onboarding prompt'],
  ['Customer renames topic', 'Topic Visibility', 'Rename affects display; data keyed on topic_id (immutable)'],
  ['Prompt reassigned to different topic', 'Topic Visibility', 'New topic gets samples from this point on; old topic keeps historical'],
  ['Customer deletes topic with tagged prompts', 'Topic Visibility', 'Prompts move to "Untagged"; historical topic data preserved'],
  ['Competitor has no tracked prompts in this topic', 'Topic Visibility (hover)', 'Tooltip: "Competitor has no comparable prompts"'],
  ['Topic × LLM cross-filter with < 50 samples', 'Both combined', 'Show number with "(low confidence)" tag'],
], [3200, 2500, 3660]));

// ── 7. Engineering Implementation ──────────────────────────────────────────
children.push(h1('7. Engineering Implementation'));
children.push(para('Both metrics reuse compute_visibility() from the Visibility spec. Add filter parameters and confidence checks.'));

children.push(...code(
  'def get_llm_matrix(account_id, brands, window_days=7):\n' +
  '    """Compute all cells for the LLM Matrix in one query."""\n' +
  '    LLMS = ["chatgpt", "perplexity", "gemini", "claude", "copilot"]\n' +
  '    matrix = {}\n' +
  '    for brand in brands:\n' +
  '        row = {}\n' +
  '        for llm in LLMS:\n' +
  '            samples = db.query("""\n' +
  '                SELECT * FROM samples\n' +
  '                WHERE brand_id = %s AND account_id = %s\n' +
  '                AND llm = %s\n' +
  '                AND sampled_at >= NOW() - INTERVAL \'%s days\'\n' +
  '            """, brand.id, account_id, llm, window_days)\n' +
  '            row[llm] = cell_state(samples)\n' +
  '        matrix[brand.name] = row\n' +
  '\n' +
  '    # Apply biggest-gap highlight for user\'s row\n' +
  '    user_brand = get_user_brand(account_id)\n' +
  '    if user_brand.name in matrix:\n' +
  '        matrix[user_brand.name] = mark_biggest_gap(matrix[user_brand.name], threshold=15)\n' +
  '    return matrix\n' +
  '\n' +
  '\n' +
  'def cell_state(samples):\n' +
  '    if len(samples) < 50:\n' +
  '        if days_of_data(samples) < 3:\n' +
  '            return {"display": "Collecting...", "state": "warming_up"}\n' +
  '        return {"display": "—", "state": "insufficient_data"}\n' +
  '    if not any(s.brand_mentioned for s in samples):\n' +
  '        return {"display": "—", "state": "never_appeared"}\n' +
  '    return {"display": compute_visibility(samples), "state": "ok"}\n' +
  '\n' +
  '\n' +
  'def get_topic_visibility(account_id, window_days=7):\n' +
  '    """Compute per-topic scores, hide topics with < 3 prompts."""\n' +
  '    topics = db.query("""\n' +
  '        SELECT t.id, t.name, COUNT(p.id) as prompt_count\n' +
  '        FROM topics t\n' +
  '        LEFT JOIN prompts p ON p.topic_id = t.id\n' +
  '        WHERE t.account_id = %s\n' +
  '        GROUP BY t.id\n' +
  '        HAVING COUNT(p.id) >= 3\n' +
  '    """, account_id)\n' +
  '\n' +
  '    result = []\n' +
  '    for topic in topics:\n' +
  '        samples = get_samples_for_topic(topic.id, window_days)\n' +
  '        result.append({\n' +
  '            "topic_id": topic.id, "name": topic.name,\n' +
  '            "prompt_count": topic.prompt_count,\n' +
  '            "score": compute_visibility(samples),\n' +
  '        })\n' +
  '\n' +
  '    # Add untagged bucket if any untagged prompts\n' +
  '    untagged = get_samples_untagged(account_id, window_days)\n' +
  '    if untagged.prompt_count > 0:\n' +
  '        result.append({\n' +
  '            "topic_id": None, "name": "Untagged",\n' +
  '            "prompt_count": untagged.prompt_count,\n' +
  '            "score": compute_visibility(untagged.samples),\n' +
  '            "styling": "grey",\n' +
  '        })\n' +
  '\n' +
  '    return sorted(result, key=lambda x: x["score"], reverse=True)'
));

// ── 8. Locked Decisions Summary ────────────────────────────────────────────
children.push(h1('8. Locked Decisions Summary'));
children.push(para('All decisions for both metrics. Ready for engineering.'));

children.push(makeTable([
  ['#', 'Metric', 'Decision', 'Locked Choice'],
  ['1', 'LLM Matrix', 'Empty cell (never appeared)', '"—"'],
  ['2', 'LLM Matrix', 'Empty cell (warm-up < 3 days)', '"Collecting..." grey'],
  ['3', 'LLM Matrix', 'Empty cell (API failure)', 'Grey + tooltip'],
  ['4', 'LLM Matrix', 'Min sample size to show number', '≥ 50'],
  ['5', 'LLM Matrix', 'Brand row order', 'By overall visibility ↓'],
  ['6', 'LLM Matrix', 'LLM column order', 'Fixed alphabetical'],
  ['7', 'LLM Matrix', 'W/W change per cell', 'On hover only'],
  ['8', 'LLM Matrix', 'Cell trend sparkline', 'V1.5'],
  ['9', 'LLM Matrix', 'Biggest-gap highlight', 'Bold border, only if gap ≥ 15'],
  ['10', 'LLM Matrix', 'Cell coloring', 'Subtle grayscale only (no red/green)'],
  ['11', 'Topic Visibility', 'Who defines topics', 'Customer manual (V1)'],
  ['12', 'Topic Visibility', 'Auto-suggest at onboarding', 'Yes — Claude offers, customer approves'],
  ['13', 'Topic Visibility', 'Min prompts per topic', '≥ 3 to display'],
  ['14', 'Topic Visibility', 'Prompt-topic relationship', 'One topic per prompt (V1)'],
  ['15', 'Topic Visibility', 'Untagged handling', 'Bucket at bottom with grey styling'],
  ['16', 'Topic Visibility', 'Sort order', 'Descending by score (toggle to ascending)'],
  ['17', 'Topic Visibility', 'Competitor comparison', 'On hover if ≥ 3 shared prompts'],
  ['18', 'Topic Visibility', 'W/W change', 'On hover only'],
  ['19', 'Topic Visibility', 'Topic renaming', 'Display-level only; topic_id immutable'],
  ['20', 'Topic Visibility', 'Cross-filter low sample', 'Show with "(low confidence)" tag'],
], [500, 1800, 2600, 4460]));

// ── 9. Not in V1 ───────────────────────────────────────────────────────────
children.push(h1('9. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Deferred to', 'Why'],
  ['Cell trend sparklines (LLM Matrix)', 'V1.5', 'Adds visual complexity; low value pre-launch'],
  ['Per-prompt drill-down inside LLM Matrix cell', 'V1.5', 'Sub-cell noise too high at 2 samples/day'],
  ['Auto-clustered topics (no customer input)', 'V1.5', 'Requires ML; V1 keeps customer in control'],
  ['Multi-tag prompts (one prompt = multiple topics)', 'V1.5', 'Data model change; wait for customer requests'],
  ['Topic × LLM combined heat-map view', 'V1.5', 'Compound filter has small sample sizes'],
  ['Red/green heat coloring', 'V1.5+', 'Accessibility + minimalist design push back'],
  ['Adding 6th LLM (Meta AI, Grok)', 'V2', 'Enterprise ask; V1 stays at 5'],
  ['Historical topic performance timeline', 'V2', 'Needs longer data horizon'],
], [3500, 1200, 4660]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('C.1 CRITICAL — LLM Matrix per-cell formula was degenerate (FIXED)'));
children.push(paraMixed([bold('Bug: '), txt('The full visibility formula (mention 0.50 + position 0.30 + llm_coverage 0.20) was applied to samples filtered to ONE LLM. In a single-LLM slice, llm_coverage = 1/1 tracked = a constant, so ~20 points of every cell were dead weight and every cell was capped around 84. The worked examples showing cells of 78, 81, etc. are mathematically UNREACHABLE by the real product. If a sales demo shows a number the product cannot produce, the first real login breaks trust.')]));
children.push(...code(
  '# WRONG (original this doc):\n' +
  'cell_score = compute_visibility(single_llm_samples)  # llm_coverage constant, cap ~84\n' +
  '\n' +
  '# FIXED — re-normalize to just mention + position for single-LLM cells:\n' +
  'cell_score = (mention_rate * 0.625) + (position_quality * 0.375)\n' +
  '# 0.625/0.375 = the 50/30 split re-normalized to sum to 1.0 (drop coverage)\n' +
  '# Range now a true 0-100. No dead constant.'
));
children.push(paraMixed([bold('Action: '), txt('ALL worked examples in this doc (Section 9 and elsewhere) showing per-cell numbers must be recomputed with the 0.625/0.375 formula before any customer demo. Topic Visibility (which uses the FULL formula across all LLMs) is unaffected — only the single-LLM Matrix cells change.')]));

children.push(h2('C.2 V1 tracks 4 LLMs, not 5'));
children.push(para(
  'Copilot is dropped from V1 (no API, scraping risk) and returns in V1.5. The LLM Matrix in V1 shows 4 columns: ChatGPT, Perplexity, Gemini, Claude. Column layout must handle a variable LLM count (already future-proofed per LM6-era decision). 9-LLM expansion also lands in V1.5.'
));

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
