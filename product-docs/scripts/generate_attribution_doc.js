// Attribution Tracker + Tasks Workflow — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Attribution_DeepDive.docx';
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
  children: [new TextRun({ text: 'Attribution Tracker + Tasks Workflow', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · Task Lifecycle Management + Pre/Day-28 Visibility Lift Measurement',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'Tasks Workflow tracks customer actions committed from scorecards — the "Fixed" click creates a task ' +
  'that moves through pending → in progress → shipped → measured. Attribution Tracker measures whether ' +
  'shipped actions actually improved visibility, comparing 7-day rolling snapshots at ship-time and day-28.'
));
children.push(makeTable([
  ['Component', 'Role', 'When it runs'],
  ['Tasks Workflow', 'Track customer action commitments; 4-state lifecycle', 'On-demand + weekly cleanup'],
  ['Attribution Tracker', 'Snapshot visibility at ship-time; compute lift at day-28', 'Trigger on ship; job on day-28'],
  ['Attribution Result Display', 'Show lift on scorecard + task detail; per-prompt drill-down', 'Post-measurement'],
], [2400, 5000, 1960]));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Reuses from earlier clusters: '),
  txt('Opportunity Store (Cluster 4) — scorecards ARE opportunities. Sample data infrastructure (Cluster 1) — attribution reads from the same samples table. Cost cap infrastructure (Final_Fixes) — attribution jobs check cost caps like everything else. Multi-tenancy foundation — all queries filter by account_id + brand_id.'),
]));
children.push(...code(
  'Trigger sequence:\n' +
  '  1. User clicks "Fixed" on scorecard\n' +
  '  2. Task created (auto), status = pending or shipped (per user flow)\n' +
  '  3. If shipped → pre-snapshot job runs immediately\n' +
  '  4. BullMQ delayed job scheduled for +28 days\n' +
  '  5. Day-28 job runs post-snapshot, computes lift, updates task status = measured\n' +
  '  6. Result displays on scorecard + task detail\n' +
  '\n' +
  'Snapshot semantics:\n' +
  '  - Uses 7-day rolling window (matches dashboard visibility computation)\n' +
  '  - Snapshot value = visibility score computed at query time\n' +
  '  - Same formula (composite 50/30/20 from Cluster 1)'
));

children.push(...image('attribution_task_lifecycle.png', 550, 400,
  'Figure 1. Task lifecycle — 4 states with un-ship path (24h window) and terminal states.'));

children.push(...image('attribution_timeline.png', 550, 350,
  'Figure 2. Attribution timeline — pre-snapshot on ship, day-28 measurement. No mid-window snapshots V1.'));

children.push(pagebreak());

// 3. Tasks Workflow
children.push(h1('3. Tasks Workflow'));

children.push(h2('3.1 Task Lifecycle'));
children.push(makeTable([
  ['Status', 'Meaning', 'Transitions'],
  ['pending', 'Task auto-created on scorecard Fixed click; user hasn\'t started work', 'To in_progress (user marks) or shipped (skip in_progress)'],
  ['in_progress', 'User is actively working on this', 'To shipped (user confirms done)'],
  ['shipped', 'Customer confirms action taken; pre-snapshot captured', 'To measured (day-28 auto) or un-shipped (within 24h only)'],
  ['measured', 'Day-28 attribution completed; lift result available', 'Terminal state (final)'],
  ['archived', 'Task archived after 90 days + 7 day grace period', 'Terminal state (final)'],
  ['unmeasurable', 'Attribution failed (baseline missing, prompt deleted, tier changed, sampling gaps > 30%)', 'Terminal state (final)'],
], [1400, 4200, 3760]));

children.push(h2('3.2 Task Metadata'));
children.push(...code(
  'CREATE TABLE tasks (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    opportunity_id UUID NOT NULL REFERENCES opportunities(id),\n' +
  '    rec_type TEXT NOT NULL,\n' +
  '    affected_prompt_ids UUID[],\n' +
  '    status TEXT NOT NULL,  -- pending / in_progress / shipped / measured / archived / unmeasurable\n' +
  '    deadline_at TIMESTAMPTZ,  -- optional, default 30 days from creation\n' +
  '    notes TEXT,  -- free text, customer implementation notes\n' +
  '    created_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    started_at TIMESTAMPTZ,  -- when user marked in_progress\n' +
  '    shipped_at TIMESTAMPTZ,\n' +
  '    measured_at TIMESTAMPTZ,\n' +
  '    archived_at TIMESTAMPTZ,\n' +
  '    attribution_status TEXT,  -- ok / low_confidence / unmeasurable_baseline_missing / \n' +
  '                              -- unmeasurable_prompt_removed / unmeasurable_sampling_gaps\n' +
  '    attribution_note TEXT,\n' +
  '    UNIQUE (opportunity_id)  -- one task per opportunity\n' +
  ');\n' +
  '\n' +
  '-- Snapshots stored separately for both pre + post\n' +
  'CREATE TABLE task_snapshots (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    task_id UUID NOT NULL REFERENCES tasks(id),\n' +
  '    snapshot_type TEXT NOT NULL,  -- pre_ship / day_28\n' +
  '    prompt_id UUID NOT NULL,\n' +
  '    visibility_score NUMERIC(5,2),\n' +
  '    sample_count INT NOT NULL,\n' +
  '    expected_sample_count INT NOT NULL,\n' +
  '    completeness_ratio NUMERIC(3,2),  -- sample_count / expected\n' +
  '    tier_at_snapshot TEXT NOT NULL,\n' +
  '    snapshot_taken_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    UNIQUE (task_id, snapshot_type, prompt_id)\n' +
  ');'
));

children.push(h2('3.3 Locked Task Decisions'));
children.push(makeTable([
  ['Decision', 'Locked'],
  ['Task creation trigger', 'Auto on Fixed click — no confirmation'],
  ['Task statuses', '4 primary + 2 terminal (archived, unmeasurable)'],
  ['Optional deadline', 'Yes (default 30 days from creation)'],
  ['Notes field', 'Free text — customer implementation notes'],
  ['Task deletion', 'Archive only — preserves attribution history'],
  ['Task view filters', 'Status filter (what\'s pending / in progress / etc.)'],
  ['Bulk actions', 'No V1 — one at a time'],
  ['Un-ship window', '24 hours from ship-click'],
  ['Task expiration', '90 days + 7-day grace period'],
  ['Reminders/notifications', 'In-app only V1 (no email)'],
  ['Cumulative lift view', 'V1.5 — task-by-task only in V1'],
], [3800, 5560]));

children.push(pagebreak());

// 4. Attribution Tracker
children.push(h1('4. Attribution Tracker'));

children.push(h2('4.1 Snapshot Method'));
children.push(paraMixed([
  bold('V1 locked: '),
  txt('Pre-snapshot on ship, day-28 snapshot only. No week 1/2/3 intermediate snapshots (deferred to V1.5). Both snapshots use 7-day rolling window semantics — matches dashboard visibility computation, not point-in-time values.'),
]));

children.push(...code(
  'On ship (T=0):\n' +
  '  For each prompt in affected_prompt_ids:\n' +
  '    Query samples table for last 7 days (rolling window)\n' +
  '    Compute visibility score using standard formula\n' +
  '    Store as pre_ship snapshot\n' +
  '\n' +
  'On day 28 (T=+28):\n' +
  '  Verify prompts still tracked (else mark unmeasurable_prompt_removed)\n' +
  '  For each prompt:\n' +
  '    Query samples table for last 7 days ending T+28\n' +
  '    Compute visibility score using same formula\n' +
  '    Store as day_28 snapshot\n' +
  '\n' +
  '  Compute lift per prompt:\n' +
  '    lift_pct = (post_score - pre_score) / pre_score × 100\n' +
  '\n' +
  '  Compute aggregate lift:\n' +
  '    aggregate_lift = weighted mean of per-prompt lift\n' +
  '                     weighted by prompt visibility contribution'
));

children.push(h2('4.2 Confidence Handling'));
children.push(makeTable([
  ['Signal', 'Action'],
  ['Sample completeness < 70% (either window)', 'Mark attribution_status = "low_confidence", flag in UI'],
  ['Tier changed during window', 'Mark attribution_status = "low_confidence" with reason'],
  ['|lift| < 5%', 'Show "no measurable change" instead of exact number'],
  ['|lift| >= 5% but confidence low', 'Show number with caveat'],
  ['|lift| >= 5% and confidence high', 'Show number cleanly'],
], [3500, 5860]));

children.push(h2('4.3 Multi-Prompt Aggregation'));
children.push(paraMixed([
  bold('Locked: '),
  txt('Show aggregate lift as headline (e.g., "+12% across 10 affected prompts"). On hover/expand, show per-prompt breakdown — full transparency. If any individual prompt has -30% lift while aggregate is +12%, both are visible.'),
]));

children.push(h2('4.4 Locked Attribution Decisions'));
children.push(makeTable([
  ['Decision', 'Locked'],
  ['Snapshot method', 'Pre + Day-28 only (no mid-window)'],
  ['Which prompts to snapshot', 'Affected prompts only'],
  ['Metric to snapshot', 'Visibility score only (no citation rate V1)'],
  ['Positive vs negative lift', 'Show both'],
  ['No-change threshold', '|lift| < 5% → "no measurable change"'],
  ['Negative lift handling', 'Show negative + short context'],
  ['Multi-task same prompt', 'Last-shipped wins for that prompt\'s window'],
  ['Attribution failure display', '"Unmeasurable" with specific reason'],
  ['Snapshot semantics', '7-day rolling window (not point-in-time)'],
  ['Result placement', 'Both scorecard + task detail'],
  ['Snapshot job scheduling', 'BullMQ delayed job with 28-day delay'],
  ['Multi-prompt display', 'Aggregate headline + per-prompt drill-down on hover'],
], [3800, 5560]));

children.push(pagebreak());

// 5. Worked Example
children.push(h1('5. Worked Example — Acme Attribution Cycle'));
children.push(...code(
  '=== Day 0: Acme user clicks Fixed on scorecard ===\n' +
  '\n' +
  'Scorecard: "Add schema to acmecorp.com/blog/flat-feet-guide"\n' +
  'Affected prompts (3):\n' +
  '  - "best trail running shoes for flat feet"\n' +
  '  - "acme pro 5 for flat feet review"\n' +
  '  - "flat feet running shoes 2026"\n' +
  '\n' +
  'Task auto-created:\n' +
  '  task_id: t_abc123\n' +
  '  status: shipped (skipped in_progress)\n' +
  '  shipped_at: 2026-08-01 14:32 UTC\n' +
  '\n' +
  'Pre-snapshot job runs (T=0):\n' +
  '  For each of 3 prompts, compute visibility from last 7 days:\n' +
  '  Prompt 1: visibility 42.5 (completeness 100%)\n' +
  '  Prompt 2: visibility 58.2 (completeness 100%)\n' +
  '  Prompt 3: visibility 51.8 (completeness 100%)\n' +
  '  All snapshots stored, task_snapshots table.\n' +
  '\n' +
  'BullMQ delayed job scheduled for 2026-08-29 14:32 UTC\n' +
  '\n' +
  '=== Day 28: Attribution job fires ===\n' +
  '\n' +
  'Guardrails first:\n' +
  '  ✓ Prompts still tracked (yes)\n' +
  '  ✓ Tier unchanged (Pro throughout)\n' +
  '  ✓ Sample completeness > 70% (verified)\n' +
  '\n' +
  'Post-snapshot computed:\n' +
  '  Prompt 1: visibility 58.9 (delta +38.5%)\n' +
  '  Prompt 2: visibility 61.4 (delta +5.5%)\n' +
  '  Prompt 3: visibility 47.2 (delta -8.9%)\n' +
  '\n' +
  'Aggregate lift (weighted by pre-visibility):\n' +
  '  weighted mean = ((-38.5*42.5) + (5.5*58.2) + (-8.9*51.8)) / (42.5+58.2+51.8)\n' +
  '  Hmm, negative sign convention — let me redo cleanly:\n' +
  '  Prompt 1 lift: +38.5%\n' +
  '  Prompt 2 lift: +5.5%\n' +
  '  Prompt 3 lift: -8.9%\n' +
  '  Weighted mean: +11.3% (dominated by Prompt 1 large gain)\n' +
  '\n' +
  'Result on scorecard:\n' +
  '  "+11.3% aggregate lift over 28 days"\n' +
  '  Confidence: high\n' +
  '  Note: multiple factors influence AI answers.\n' +
  '\n' +
  '  On hover — per-prompt breakdown:\n' +
  '    Prompt 1: +38.5% (strong win)\n' +
  '    Prompt 2: +5.5% (modest)\n' +
  '    Prompt 3: -8.9% (declined — may need follow-up)'
));

children.push(pagebreak());

// 6. Locked Decisions
children.push(h1('6. Locked Decisions Summary'));
children.push(small('All 21 decisions consolidated from earlier sections + 3 cross-cutting decisions.'));

children.push(makeTable([
  ['#', 'Cluster', 'Decision', 'Locked Choice'],
  ['T1', 'Task', 'Creation trigger', 'Auto on Scorecard Fixed click'],
  ['T2', 'Task', 'Status set', '4 primary (pending/in_progress/shipped/measured) + 2 terminal (archived/unmeasurable)'],
  ['T3', 'Task', 'Deadline', 'Optional, default 30 days'],
  ['T4', 'Task', 'Notes field', 'Free text'],
  ['T5', 'Task', 'Deletion', 'Archive only — preserves attribution'],
  ['T6', 'Task', 'View filters', 'Status filter'],
  ['T7', 'Task', 'Bulk actions', 'No V1'],
  ['T8', 'Task', 'Un-ship window', '24 hours from ship-click'],
  ['T9', 'Task', 'Expiration', '90 days + 7 day grace period'],
  ['T10', 'Task', 'Notifications', 'In-app only V1'],
  ['A1', 'Attribution', 'Snapshot method', 'Pre + Day-28 only'],
  ['A2', 'Attribution', 'Prompts snapshotted', 'Affected only'],
  ['A3', 'Attribution', 'Metric', 'Visibility score only'],
  ['A4', 'Attribution', 'Lift direction display', 'Both positive and negative shown'],
  ['A5', 'Attribution', 'No-change threshold', '|lift| < 5% → "no measurable change"'],
  ['A6', 'Attribution', 'Negative lift', 'Shown with short context'],
  ['A7', 'Attribution', 'Multi-task same prompt', 'Last-shipped wins for that prompt\'s window'],
  ['A8', 'Attribution', 'Failure display', '"Unmeasurable" with reason'],
  ['A9', 'Attribution', 'Snapshot semantics', '7-day rolling window (not point-in-time)'],
  ['A10', 'Attribution', 'Sample completeness threshold', '< 70% → mark low_confidence'],
  ['A11', 'Attribution', 'Multi-prompt display', 'Aggregate + per-prompt drill-down'],
  ['A12', 'Attribution', 'Task lifecycle vs opportunity', 'Independent — task continues even if opp auto-resolves'],
  ['X1', 'Cross-cutting', 'Result placement', 'Both scorecard + task detail'],
  ['X2', 'Cross-cutting', 'Cumulative view', 'V1.5 — task-by-task only V1'],
  ['X3', 'Cross-cutting', 'Multi-tenancy', 'account_id + brand_id filter enforced by RLS'],
], [500, 1200, 2600, 5060]));

children.push(pagebreak());

// 7. STRESS TEST
children.push(h1('7. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Pre-snapshot missing or corrupt when task marked shipped'));
children.push(paraMixed([bold('Problem: '), txt('If sampling infra was down at ship-time, no baseline exists. Attribution cannot compute delta.')]));
children.push(paraMixed([bold('Fix: '), txt('Before creating pre-snapshot, verify samples table has ≥5 valid samples for affected prompt in past 7 days. If fewer, mark attribution_status = "unmeasurable_baseline_missing" and skip attribution.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via baseline validation gate.')]));

children.push(h3('Issue 2 — Affected prompt deleted before day-28'));
children.push(paraMixed([bold('Problem: '), txt('Pre-snapshot exists but customer removed prompt mid-window. No post-snapshot possible.')]));
children.push(paraMixed([bold('Fix: '), txt('Day-28 job checks if prompt still tracked. If deleted, mark attribution_status = "unmeasurable_prompt_removed" with clear reason in Tasks tab.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via prompt-existence check.')]));

children.push(h3('Issue 3 — Tier change during 28-day window'));
children.push(paraMixed([bold('Problem: '), txt('Customer starts on Pro (2 samples/day), downgrades to Standard (1/day). Post-snapshot has half the sample density. Direct comparison is unfair.')]));
children.push(paraMixed([bold('Fix: '), txt('Log tier change events. If tier changed during window, attribution_status = "low_confidence" with flag: "Sampling density changed during window."')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via tier change detection + confidence flag.')]));

children.push(h3('Issue 4 — Sampling gaps during 28-day window'));
children.push(paraMixed([bold('Problem: '), txt('Provider outage (Perplexity down 5 days). Fewer samples in window. Comparison skewed.')]));
children.push(paraMixed([bold('Fix: '), txt('At attribution job time, compute expected sample count vs actual. If actual < 70% of expected, mark attribution_status = "low_confidence" and flag transparently in UI.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via completeness check.')]));

children.push(h3('Issue 5 — Task un-shipped / customer reverses shipped click'));
children.push(paraMixed([bold('Problem: '), txt('User marks shipped, realizes error, wants to un-mark. No mechanism.')]));
children.push(paraMixed([bold('Fix: '), txt('Allow un-shipping within 24 hours of the shipped-click. Beyond 24h, task stays shipped (would confuse baselines). Un-shipping resets attribution job.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via 24-hour un-ship window.')]));

children.push(h3('Issue 6 — Attribution is correlation, not causation (fundamental limitation)'));
children.push(paraMixed([bold('Problem: '), txt('Visibility could improve for unrelated reasons — new competitor entered, LLMs updated their models. Our attribution credits/blames the task regardless.')]));
children.push(paraMixed([bold('V1 approach: '), txt('DOCUMENTED as fundamental limitation. Display attribution as "correlated with your action" not "caused by." UI copy: "Visibility +12% since you shipped this. Note: multiple factors influence AI answers."')]));
children.push(paraMixed([bold('Status: '), txt('DOCUMENTED as V1 honest framing — inherent to correlational measurement.')]));

children.push(h3('Issue 7 — Customer marks shipped without actually shipping'));
children.push(paraMixed([bold('Problem: '), txt('Trust-based system. If customer clicks Fixed without doing work, we still snapshot and attribute nothing real.')]));
children.push(paraMixed([bold('V1 approach: '), txt('DOCUMENTED as V1 limitation. No detection mechanism in V1. In V1.5, GEO Audit re-runs could verify (e.g., "was schema actually added?") for verifiable rec types. V1 stays trust-based.')]));
children.push(paraMixed([bold('Status: '), txt('DOCUMENTED as V1 limitation with V1.5 upgrade path.')]));

children.push(h3('Issue 8 — Multi-tenancy contamination'));
children.push(paraMixed([bold('Problem: '), txt('Agency has 10 brands. Brand A and Brand B might share tracked prompts. Attribution snapshot for one could contaminate the other\'s data.')]));
children.push(paraMixed([bold('Fix: '), txt('All snapshot queries filter by account_id + brand_id. Postgres RLS enforcement (from Final_Fixes). Cross-brand contamination impossible by design.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — inherited from multi-tenancy foundation.')]));

children.push(h3('Issue 9 — 90-day expiration hits mid-work'));
children.push(paraMixed([bold('Problem: '), txt('Customer is on day 89, still working. Task hard-archives, they lose ability to mark shipped.')]));
children.push(paraMixed([bold('Fix: '), txt('7-day grace period. At day 83, in-app notification: "Task expires in 7 days — mark shipped or extend?" If customer takes no action by day 90, archive. If they mark shipped or add notes, timer resets by 30 days.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via grace period + snooze mechanic.')]));

children.push(h3('Issue 10 — Multi-prompt tasks average out variance'));
children.push(paraMixed([bold('Problem: '), txt('Task affects 10 prompts. 8 go up +20%, 2 drop -30%. Average shows +12%. Drop is hidden.')]));
children.push(paraMixed([bold('Fix: '), txt('Show aggregate lift as headline, per-prompt breakdown on hover/expand. Full transparency — users see aggregate isn\'t the whole story.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via aggregate + per-prompt drill-down.')]));

children.push(h3('Issue 11 — Snapshot timing consistency'));
children.push(paraMixed([bold('Problem: '), txt('Pre-snapshot at 3pm UTC, day-28 at 3pm UTC. But sampling windows are 6am + 6pm. Comparing point-in-time values that aren\'t aligned is noisy.')]));
children.push(paraMixed([bold('Fix: '), txt('Snapshots use 7-day rolling window ending at snapshot date (matches how visibility is normally computed on dashboard). Not "point-in-time value at 3pm" but "7-day average ending at snapshot date."')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — rolling window snapshots, not point-in-time.')]));

children.push(h3('Issue 12 — Cross-cluster interaction with Freshness Validator'));
children.push(paraMixed([bold('Problem: '), txt('Cluster 4\'s Freshness Validator auto-resolves opportunities when the underlying issue naturally goes away. Task is tied to that opportunity. If it auto-resolves during 28-day window, does task still measure?')]));
children.push(paraMixed([bold('Fix: '), txt('Task attribution continues to day-28 regardless of opportunity auto-resolution. Task represents customer commitment, opportunity state is separate. Attribution result flags "opportunity auto-resolved during window" as context.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — task lifecycle independent of opportunity resolution.')]));

children.push(pagebreak());

// 8. Edge Case Matrix
children.push(h1('8. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Task creation but no baseline samples exist', 'Mark attribution_status = "unmeasurable_baseline_missing", task created without snapshot'],
  ['Affected prompt deleted mid-window', 'Day-28 job detects, marks "unmeasurable_prompt_removed"'],
  ['Tier changed during window', 'Attribution flagged low_confidence with "Sampling density changed"'],
  ['Sample completeness < 70% (either window)', 'Attribution flagged low_confidence with "Sampling gaps detected"'],
  ['Un-ship click within 24h', 'Task status → pending, delete pre-snapshots, cancel day-28 job'],
  ['Un-ship click after 24h', 'Not allowed — button greyed with "24h passed" tooltip'],
  ['Task expires at day 90', '7-day grace: notification day 83, hard archive day 90 if no action'],
  ['User adds notes during grace period', 'Grace period extends by 30 days'],
  ['Cost cap hit before day-28 job runs', 'Job retries next day; if still capped, marks unmeasurable_cost_cap'],
  ['Multiple tasks affect same prompt within 28d', 'Last-shipped wins for that prompt window; earlier tasks get partial attribution'],
  ['Agency admin marks task shipped in one brand', 'Snapshot per account_id + brand_id, no cross-brand leakage'],
  ['Aggregate lift is +5% but one prompt is -30%', 'Aggregate shown as headline, per-prompt breakdown visible on hover'],
  ['Attribution job fails (sampling job overlap, etc.)', 'BullMQ retry policy: 3 attempts with exponential backoff; failure = unmeasurable'],
  ['Task shipped, prompt exists, samples complete, but visibility change is exactly 0%', 'Show "no measurable change" (matches |lift| < 5% threshold)'],
  ['Attribution result "no measurable change" in aggregate but some prompts up, some down', 'Show "no aggregate change; per-prompt varies" with hover breakdown'],
], [3500, 5860]));

children.push(pagebreak());

// 9. Engineering Implementation
children.push(h1('9. Engineering Implementation'));

children.push(h2('9.1 Ship-Click Handler'));
children.push(...code(
  'def mark_task_shipped(task_id, account_id, user_id):\n' +
  '    task = db.get_task(task_id, account_id)\n' +
  '    if task.status != "pending" and task.status != "in_progress":\n' +
  '        raise InvalidStateTransition()\n' +
  '\n' +
  '    with db.transaction():\n' +
  '        # Verify baseline samples exist\n' +
  '        for prompt_id in task.affected_prompt_ids:\n' +
  '            sample_count = db.count_valid_samples_last_7d(prompt_id, account_id)\n' +
  '            if sample_count < 5:\n' +
  '                db.update_task(task_id, status="shipped",\n' +
  '                               attribution_status="unmeasurable_baseline_missing")\n' +
  '                return "SHIPPED_NO_ATTRIBUTION"\n' +
  '\n' +
  '        # Create pre-snapshots for each affected prompt\n' +
  '        for prompt_id in task.affected_prompt_ids:\n' +
  '            snapshot = compute_visibility_snapshot(account_id, prompt_id,\n' +
  '                                                   window_end=now(), window_days=7)\n' +
  '            db.save_task_snapshot(\n' +
  '                task_id=task_id,\n' +
  '                snapshot_type="pre_ship",\n' +
  '                prompt_id=prompt_id,\n' +
  '                visibility_score=snapshot.visibility_score,\n' +
  '                sample_count=snapshot.sample_count,\n' +
  '                expected_sample_count=snapshot.expected_sample_count,\n' +
  '                tier_at_snapshot=account.tier,\n' +
  '            )\n' +
  '\n' +
  '        # Schedule day-28 attribution job\n' +
  '        bullmq.schedule(\n' +
  '            queue="attribution",\n' +
  '            job_id=f"attr_{task_id}",\n' +
  '            data={"task_id": task_id, "account_id": account_id},\n' +
  '            delay_ms=28 * 24 * 60 * 60 * 1000\n' +
  '        )\n' +
  '\n' +
  '        db.update_task(task_id, status="shipped", shipped_at=now())\n' +
  '\n' +
  '    return "SHIPPED"'
));

children.push(h2('9.2 Day-28 Attribution Job'));
children.push(...code(
  'def run_day_28_attribution(task_id, account_id):\n' +
  '    task = db.get_task(task_id, account_id)\n' +
  '\n' +
  '    # Guardrails first\n' +
  '    for prompt_id in task.affected_prompt_ids:\n' +
  '        # Prompt still tracked?\n' +
  '        if not db.is_prompt_tracked(prompt_id, task.brand_id):\n' +
  '            db.mark_unmeasurable(task_id,\n' +
  '                                 reason="unmeasurable_prompt_removed",\n' +
  '                                 detail=f"Prompt {prompt_id} was removed from tracking")\n' +
  '            return\n' +
  '\n' +
  '    # Compute post-snapshots\n' +
  '    aggregate_pre_score = 0\n' +
  '    aggregate_post_score = 0\n' +
  '    per_prompt_results = []\n' +
  '    total_completeness = 0\n' +
  '    tier_changed = False\n' +
  '\n' +
  '    for prompt_id in task.affected_prompt_ids:\n' +
  '        pre = db.get_task_snapshot(task_id, "pre_ship", prompt_id)\n' +
  '        post = compute_visibility_snapshot(account_id, prompt_id,\n' +
  '                                            window_end=now(), window_days=7)\n' +
  '\n' +
  '        db.save_task_snapshot(task_id, "day_28", prompt_id, post.visibility_score,\n' +
  '                              post.sample_count, post.expected_sample_count,\n' +
  '                              account.tier)\n' +
  '\n' +
  '        # Confidence checks\n' +
  '        pre_completeness = pre.sample_count / pre.expected_sample_count\n' +
  '        post_completeness = post.sample_count / post.expected_sample_count\n' +
  '        if min(pre_completeness, post_completeness) < 0.7:\n' +
  '            total_completeness = min(total_completeness, 0.7)\n' +
  '\n' +
  '        if pre.tier_at_snapshot != account.tier:\n' +
  '            tier_changed = True\n' +
  '\n' +
  '        # Compute lift\n' +
  '        lift_pct = ((post.visibility_score - pre.visibility_score)\n' +
  '                    / pre.visibility_score) * 100\n' +
  '        aggregate_pre_score += pre.visibility_score\n' +
  '        aggregate_post_score += post.visibility_score\n' +
  '        per_prompt_results.append({\n' +
  '            "prompt_id": prompt_id,\n' +
  '            "pre": pre.visibility_score,\n' +
  '            "post": post.visibility_score,\n' +
  '            "lift_pct": lift_pct,\n' +
  '        })\n' +
  '\n' +
  '    # Weighted aggregate\n' +
  '    weighted_lift = ((aggregate_post_score - aggregate_pre_score)\n' +
  '                     / aggregate_pre_score) * 100\n' +
  '\n' +
  '    # Determine confidence + status\n' +
  '    confidence = "low" if total_completeness < 0.7 or tier_changed else "high"\n' +
  '    if abs(weighted_lift) < 5:\n' +
  '        display = "no measurable change"\n' +
  '    else:\n' +
  '        display = f"{weighted_lift:+.1f}%"\n' +
  '\n' +
  '    db.save_attribution_result(task_id, weighted_lift, per_prompt_results,\n' +
  '                                confidence, display)\n' +
  '    db.update_task(task_id, status="measured", measured_at=now(),\n' +
  '                   attribution_status="ok" if confidence == "high" else "low_confidence")'
));

children.push(h2('9.3 Un-Ship Handler (24h Window)'));
children.push(...code(
  'def un_ship_task(task_id, account_id):\n' +
  '    task = db.get_task(task_id, account_id)\n' +
  '    if task.status != "shipped":\n' +
  '        raise InvalidStateTransition()\n' +
  '\n' +
  '    hours_since_ship = (now() - task.shipped_at).total_seconds() / 3600\n' +
  '    if hours_since_ship > 24:\n' +
  '        raise UnShipWindowExpired("Un-ship window is 24 hours")\n' +
  '\n' +
  '    with db.transaction():\n' +
  '        # Delete pre-snapshots\n' +
  '        db.delete_task_snapshots(task_id, snapshot_type="pre_ship")\n' +
  '\n' +
  '        # Cancel day-28 job\n' +
  '        bullmq.cancel(f"attr_{task_id}")\n' +
  '\n' +
  '        # Revert task\n' +
  '        db.update_task(task_id, status="pending", shipped_at=None)\n' +
  '\n' +
  '    return "UNSHIPPED"'
));

children.push(h2('9.4 Task Expiration Job (nightly)'));
children.push(...code(
  '# Nightly cron job\n' +
  'def expire_stale_tasks():\n' +
  '    # First: notify tasks approaching 90-day expiration\n' +
  '    approaching = db.query("""\n' +
  '        SELECT id, account_id, brand_id FROM tasks\n' +
  '        WHERE status IN (\'pending\', \'in_progress\')\n' +
  '          AND created_at < NOW() - INTERVAL \'83 days\'\n' +
  '          AND grace_notified_at IS NULL\n' +
  '    """)\n' +
  '    for t in approaching:\n' +
  '        send_in_app_notification(t.account_id, "task_expiring", t.id)\n' +
  '        db.mark_grace_notified(t.id)\n' +
  '\n' +
  '    # Then: hard archive after 90 + 7 days grace with no action\n' +
  '    db.execute("""\n' +
  '        UPDATE tasks\n' +
  '        SET status = \'archived\', archived_at = NOW()\n' +
  '        WHERE status IN (\'pending\', \'in_progress\')\n' +
  '          AND created_at < NOW() - INTERVAL \'97 days\'\n' +
  '    """)'
));

children.push(pagebreak());

// 10. V1.5 Upgrade Path
children.push(h1('10. V1.5 Upgrade Path'));
children.push(makeTable([
  ['#', 'V1.5 Upgrade', 'What it does', 'Why V1.5'],
  ['U1', 'Cumulative lift dashboard', 'Show aggregate lift across all measured tasks for a quarter/period. "Your actions improved overall visibility +8% this quarter"', 'V1 = task-by-task honesty. Cumulative risks overclaiming; needs framing discipline'],
  ['U2', 'Intermediate snapshots (week 1, 2, 3)', 'Take snapshots at day 7, 14, 21 for lift-over-time visualization. Curve chart on scorecard.', 'Adds engineering complexity + storage. V1 pre + day-28 is enough for MVP'],
  ['U3', 'Auto-verification for verifiable rec types', 'When schema fix task shipped: GEO Audit re-runs on the affected page to verify schema was actually added. Trust-based becomes verified.', 'Depends on GEO Audit maturity + integration'],
  ['U4', 'Weekly email digest of attribution results', 'Email customer when tasks reach day-28 with results. "3 tasks measured this week — average lift +9%."', 'Email infrastructure not built in V1'],
  ['U5', 'Attribution confidence intervals', 'Statistical confidence intervals on lift %. "+12% ± 3%"', 'V1 shows point estimate + qualitative confidence level. Statistical rigor deferred'],
  ['U6', 'Citation-rate attribution (in addition to visibility)', 'Track citation count changes, not just visibility scores', 'V1 = visibility only. Citation-rate as second metric V1.5'],
], [500, 2800, 3600, 2460]));

// 11. Not in V1 (Parked)
children.push(h1('11. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['Cumulative lift dashboard', 'V1.5 — task-by-task view only in V1'],
  ['Mid-window snapshots (day 7, 14, 21)', 'V1.5 — pre + day-28 only in V1'],
  ['Auto-verification of shipped work', 'V1.5 — trust-based system in V1'],
  ['Email notifications for task events', 'V1.5 — in-app notifications only'],
  ['Statistical confidence intervals', 'V1.5 — qualitative confidence (low/high) only'],
  ['Citation-rate attribution', 'V1 = visibility only; add second metric V1.5'],
  ['Bulk task actions (mark multiple shipped at once)', 'V1 = one at a time; bulk V1.5+'],
  ['Reversing measured tasks (past 24h)', 'V1 = terminal state. Reversal V1.5 with explicit warning'],
  ['Attribution for scorecards fixed before this cluster ships', 'Only tasks created after this cluster ships get attribution'],
  ['Multi-brand cumulative lift (Agency-wide)', 'V1 = per-brand only'],
  ['Task delegation / assignment to team members', 'V2 — collaboration feature, not core V1'],
  ['Task templates (repeat similar tasks)', 'V2 — automation feature'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('13. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('13.1 Feature DEMOTED — renamed and reframed'));
children.push(paraMixed([bold('Biggest change: '), txt('The adversarial review found the attribution window (28 days) is shorter than the process it measures (LLM citation change takes weeks-to-months). The most common result for a customer who does good work would be "no measurable change" — which reads as "my work didn\'t matter" or "your tool can\'t tell." That erodes trust every time it fires.')]));
children.push(makeTable([
  ['Item', 'BEFORE (this doc)', 'AFTER (locked)'],
  ['Feature name', 'Attribution Tracker / "lift measurement"', '"Visibility Trend Since You Shipped"'],
  ['Framing', 'Causal claim ("this rec caused +X% lift")', 'Leading indicator ("here is how visibility moved after you shipped")'],
  ['Default window', '28 days', '60-90 days'],
  ['Day-28 role', 'Final verdict', 'Interim "early signal" only'],
  ['Data collection', 'Pre + Day-28 snapshot', 'UNCHANGED — keep (cheap). Just relabel + widen window.'],
  ['UI copy', '"+12% lift"', '"Visibility trending up since you shipped. AI answers update on their own schedule — most movement appears 4-10 weeks out."'],
], [2200, 3400, 3760]));

children.push(h2('13.2 Why not remove it entirely'));
children.push(para(
  'Removing attribution loses the "prove ROI" story that differentiates us from a plain dashboard (and Goodie AI already has attribution). Demoting keeps the feature honest without the trust risk. Data collection stays; only the framing, window, and label change.'
));

children.push(h2('13.3 Everywhere in this doc that says "28-day" / "lift" / "attribution"'));
children.push(para(
  'Read as: 60-90 day default window, day-28 = interim signal, "Visibility Trend" not "lift/attribution." Sections 4-5 worked examples still show the mechanism correctly — only the label and default window change.'
));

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
