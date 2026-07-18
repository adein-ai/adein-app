// Brief Generator + Brand Kit — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/BriefGenerator_DeepDive.docx';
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
  children: [new TextRun({ text: 'Brief Generator + Brand Kit', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · Lazy Paragraph Briefs, Cached System Prompts, Cost-Capped',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'Brief Generator writes the paragraph brief displayed when a user opens a scorecard. Lazy — generated only ' +
  'on demand, never proactively. Brand Kit provides the tone/voice/product context that makes briefs feel ' +
  'like they belong to the customer\'s brand.'
));
children.push(makeTable([
  ['Component', 'Role', 'Cost'],
  ['Brand Kit', 'Customer-provided tone + product context, paste at onboarding', '$0 storage'],
  ['System Prompt Assembly', 'Concat Brand Kit + our boilerplate to reach ≥2K tokens (caching threshold)', '$0 runtime'],
  ['Brief Generator', 'Sonnet 4.6 call — paragraph brief, capped output', '~$0.009-0.016 per brief'],
  ['Regeneration', 'User-triggered "Regenerate" button — one retry cheap fallback', '~$0.02 per regen'],
], [2400, 5000, 1960]));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Reuses from earlier clusters: '),
  txt('Opportunity Store (source of what to write about), Scorecard System (weekly limit + Fixed button), ' +
      'and the cost cap infrastructure locked in Final_Fixes_and_Optimization.'),
]));
children.push(...code(
  'Inputs on each brief:\n' +
  '  - opportunity_id (from Opportunity Store, Cluster 4)\n' +
  '  - account_id + brand_id (multi-tenancy)\n' +
  '  - brand_kit (per-account, cached)\n' +
  '  - our_boilerplate (versioned constant)\n' +
  '\n' +
  'Constraints (locked across clusters):\n' +
  '  - Sonnet 4.6 only (no Opus in V1)\n' +
  '  - Lazy generation (only on scorecard open)\n' +
  '  - ~7 briefs/brand/week typical volume\n' +
  '  - Paragraph format, ~300-500 tokens output (500 for prose, 800 for schema fix)'
));

children.push(...image('briefgen_pipeline.png', 550, 620,
  'Figure 1. Full generation pipeline — cost cap check, prompt assembly, LLM call, truncation guard.'));

children.push(pagebreak());

// 3. Brand Kit
children.push(h1('3. Brand Kit'));
children.push(para(
  'The customer-provided context that shapes brief tone. Free-text paste at onboarding, optional (generic ' +
  'fallback if skipped). Concatenated with a stable boilerplate to reach the caching threshold.'
));

children.push(h2('3.1 Input and Storage'));
children.push(makeTable([
  ['Aspect', 'Decision'],
  ['Input method', 'Free-text paste field at onboarding'],
  ['Character limit', '5,000 characters (~1,250 tokens)'],
  ['Required?', 'Optional — generic tone fallback used if empty'],
  ['Storage', 'Text column on accounts table + brand_kit_version integer (bumps on edit)'],
  ['Injection protection', 'Wrap paste in clear delimiters, rely on Claude system-prompt authority'],
], [3000, 6360]));

children.push(h2('3.2 Why We Combine With Our Boilerplate'));
children.push(...image('briefgen_brandkit.png', 550, 400,
  'Figure 2. Combining Brand Kit + our boilerplate produces a cacheable system prompt.'));

children.push(paraMixed([
  bold('Stress-test finding: '),
  txt('Most customers will paste a few sentences — hundreds of tokens, not thousands. Anthropic\'s cache ' +
      'requires ≥2,048 tokens for Sonnet 4.6. Caching would silently not activate without padding.'),
]));

children.push(...code(
  'Our stable boilerplate (~1,500 tokens) contains:\n' +
  '  - Detailed formatting rules (paragraph structure, no lists in body, etc.)\n' +
  '  - Tone guardrails (avoid superlatives, no marketing fluff)\n' +
  '  - Explicit example of a good brief\n' +
  '  - Explicit example of a bad brief with commentary\n' +
  '  - Rules about naming (always use exact brand name, not pronouns)\n' +
  '\n' +
  'System prompt structure:\n' +
  '  <boilerplate_v1>\n' +
  '    [our stable 1500-token boilerplate here]\n' +
  '  </boilerplate_v1>\n' +
  '\n' +
  '  <brand_kit>\n' +
  '    [customer\'s free-text paste, up to 5000 chars]\n' +
  '  </brand_kit>\n' +
  '\n' +
  '  Total: ~2,000-2,500 tokens — reliably cacheable'
));

children.push(h2('3.3 Caching Behavior'));
children.push(makeTable([
  ['Situation', 'Cache behavior'],
  ['First brief for an account (fresh session)', 'Cache write — costs 1.25x base rate'],
  ['Subsequent briefs within 5 min TTL', 'Cache read — costs 0.1x base rate (90% off)'],
  ['Brand Kit edited', 'Cache invalidates — next brief re-writes'],
  ['Our boilerplate versioned up (rare)', 'Cache invalidates for all accounts — next brief re-writes'],
  ['Rec type changes (schema fix vs content gap)', 'Cache HITS — rec type is in user prompt, not system'],
], [3500, 5860]));

children.push(pagebreak());

// 4. Brief Generator
children.push(h1('4. Brief Generator'));

children.push(h2('4.1 Rec Type Templates'));
children.push(para('Rec-type-specific framing lives in the USER prompt (not system) so the system prompt cache hits across all rec types for one account.'));

children.push(makeTable([
  ['Rec type', 'Output token cap', 'Format expected'],
  ['Content gap', '500', 'Paragraph — problem, target queries, key sections to include'],
  ['On-page rewrite', '500', 'Paragraph — what to change on the page, specific wording'],
  ['Schema fix', '800', 'Explanatory paragraph + JSON-LD code block'],
  ['Per-LLM platform-specific', '500', 'Paragraph — which LLM, what pattern that LLM prefers'],
  ['Prompt recommendation', '500', 'Paragraph — list of prompts + why'],
], [3000, 1800, 4560]));

children.push(h2('4.2 Truncation Guard'));
children.push(...code(
  'response = call_claude_sonnet(system_prompt, user_prompt, max_tokens=cap)\n' +
  '\n' +
  'if response.stop_reason == "max_tokens":\n' +
  '    # Retry once uncapped for this specific brief\n' +
  '    # Cost: acceptable — retry is rare, brief truncated mid-sentence is worse UX\n' +
  '    response = call_claude_sonnet(system_prompt, user_prompt, max_tokens=None)\n' +
  '    log_truncation_retry(opportunity_id, brand_id)\n' +
  '\n' +
  'return response.content'
));

children.push(h2('4.3 Regeneration Path'));
children.push(paraMixed([
  bold('Locked from stress test: '),
  txt('User can click "Regenerate" once per brief. Second retry costs ~$0.02 and preserves customer trust in a bad brief case (hallucination, wrong brand name).'),
]));

children.push(makeTable([
  ['Regeneration rules', 'Locked'],
  ['Trigger', 'Manual button on the brief'],
  ['Cost cap', 'Same check as initial generation'],
  ['Weekly limit impact', 'No — regeneration does NOT count against scorecard opens'],
  ['How many allowed?', '1 regeneration per brief per week'],
  ['Cache behavior', 'System prompt cache still hits — only user prompt varies (adds "regenerate this differently" hint)'],
], [3800, 5560]));

children.push(h2('4.4 Failure Handling'));
children.push(...code(
  'try:\n' +
  '    brief = generate_brief(opportunity_id, ...)\n' +
  'except LLMError:\n' +
  '    # Retry once\n' +
  '    try:\n' +
  '        brief = generate_brief(opportunity_id, ...)\n' +
  '    except LLMError:\n' +
  '        # Both attempts failed — critical UX moment\n' +
  '        refund_weekly_open(account_id, opportunity_id)  # LOCKED: refund on failure\n' +
  '        return show_error_with_manual_retry(opportunity_id)'
));

children.push(pagebreak());

// 5. Worked Example
children.push(h1('5. Worked Example — Acme Demo Data'));

children.push(h2('5.1 Brand Kit paste (Acme onboarding)'));
children.push(...code(
  'Brand: Acme Corp\n' +
  'Products: Acme Pro 5 (trail running shoe), Acme Pro 5 XT (all-terrain)\n' +
  'Tone: Direct, practical. Avoid marketing superlatives ("revolutionary",\n' +
  '"game-changing"). Speak to serious runners who care about specs.\n' +
  'Voice: We are experienced trail runners talking to fellow runners.\n' +
  'Never use "our" — always use "Acme Pro 5" by name in headings and\n' +
  'first mentions.\n' +
  'Key differentiators: Vibram outsole, 8mm drop, weight 285g.\n' +
  '\n' +
  '~750 characters, ~200 tokens — combined with our 1,500-token boilerplate\n' +
  '= 1,700-1,750 token system prompt — cacheable'
));

children.push(h2('5.2 User prompt for a content gap rec'));
children.push(...code(
  'REC_TYPE: content gap\n' +
  '\n' +
  'AFFECTED QUERY: "best trail running shoes for flat feet"\n' +
  'COMPETITOR CITED: runnersworld.com (via ChatGPT, Perplexity)\n' +
  'ACME CITED: none\n' +
  'IMPACT SCORE: 82 (high)\n' +
  '\n' +
  'Write a paragraph brief telling the Acme team what content to create\n' +
  'to earn citations for this query. Include target keyword phrasing and\n' +
  '3-4 key sections the content must cover.'
));

children.push(h2('5.3 Expected output brief (~350 tokens)'));
children.push(...code(
  'Runners with flat feet are searching for shoes with specific support\n' +
  'characteristics that Acme Pro 5 delivers but Acme currently isn\'t named\n' +
  'in AI answers for this query. runnersworld.com owns the citation slot\n' +
  'with a comparison article — Acme needs a stronger, more specific piece\n' +
  'to compete.\n' +
  '\n' +
  'Publish a guide titled "Best Trail Running Shoes for Flat Feet: A\n' +
  'Runner\'s Guide to Support and Stability" covering:\n' +
  '- Why arch support matters for flat-footed trail runners (structural\n' +
  '  explanation, not sales pitch)\n' +
  '- How Acme Pro 5\'s 8mm drop and Vibram outsole address flat-foot\n' +
  '  mechanics specifically\n' +
  '- Comparison table: Acme Pro 5 vs 2-3 competitor shoes on the specs\n' +
  '  that matter for flat feet (drop, stack height, support type)\n' +
  '- FAQ section with 4-5 specific questions runners ask (naming Acme\n' +
  '  Pro 5 explicitly in answers to trigger entity matching)\n' +
  '\n' +
  'Target the exact phrase "best trail running shoes for flat feet" in\n' +
  'title, H1, and first 200 words. Add FAQPage schema to unlock rich results.'
));

// 6. Locked Decisions
children.push(h1('6. Locked Decisions'));
children.push(makeTable([
  ['#', 'Decision', 'Locked Choice'],
  ['B1', 'Brand Kit input method', 'Free-text paste at onboarding'],
  ['B2', 'Brand Kit character cap', '5,000 characters (~1,250 tokens)'],
  ['B3', 'Brand Kit required?', 'Optional — generic tone fallback if empty'],
  ['B4', 'Brand Kit storage', 'Text column on accounts + brand_kit_version int'],
  ['B5', 'Prompt injection protection', 'Delimiter-wrapped in system prompt'],
  ['G1', 'Model', 'Sonnet 4.6 only (Opus dropped)'],
  ['G2', 'Generation timing', 'Lazy — only on scorecard open'],
  ['G3', 'System prompt structure', 'Brand Kit + our boilerplate (~2K tokens combined)'],
  ['G4', 'Rec type instructions placement', 'User prompt (not system) — preserves cache across rec types'],
  ['G5', 'Output token cap — prose', '500 tokens (content gap, rewrite, per-LLM, prompt rec)'],
  ['G6', 'Output token cap — schema fix', '800 tokens (includes JSON-LD block)'],
  ['G7', 'Truncation guard', 'Detect stop_reason=="max_tokens", retry once uncapped'],
  ['G8', 'Cost cap enforcement', 'Call check_cost_cap() before every generation'],
  ['R1', 'Regeneration allowed?', 'Yes, manual button, 1 per brief per week'],
  ['R2', 'Regeneration weekly limit impact', 'None — does NOT count against scorecard opens'],
  ['F1', 'Failure handling', 'Auto-retry once; then refund weekly-open counter + show manual retry'],
  ['C1', 'Caching strategy', 'Cache Brand Kit + boilerplate as system prompt'],
  ['C2', 'Caching on Brand Kit edit', 'Accept cache invalidation, next brief re-writes'],
  ['E1', 'Brief edits by user (in-app)', 'Read-only V1 — user copies into their own tools'],
  ['E2', 'Brief edits update the stored brief', 'No — stored version is source of truth'],
], [500, 3800, 5060]));

children.push(pagebreak());

// 7. STRESS TEST
children.push(h1('7. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Brand Kit too short for caching to activate'));
children.push(paraMixed([bold('Problem: '), txt('Anthropic caching requires ≥2,048 tokens for Sonnet. Free-text paste = typically 200-800 tokens. Caching plan silently wouldn\'t work.')]));
children.push(paraMixed([bold('Fix: '), txt('Concatenate customer Brand Kit with our stable ~1,500-token boilerplate (formatting rules, tone guardrails, examples). Combined always exceeds 2K tokens.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via B4 + G3.')]));

children.push(h3('Issue 2 — Rec-type-specific framing in system prompt would fragment cache 5 ways'));
children.push(paraMixed([bold('Problem: '), txt('If rec-type instructions live in system prompt, each rec type has a different prefix — cache requires byte-identical prefixes, so cache never hits across rec types.')]));
children.push(paraMixed([bold('Fix: '), txt('Lock rec-type framing in USER prompt. System prompt (Brand Kit + boilerplate) stays byte-stable across all 5 rec types for one account.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G3 + G4.')]));

children.push(h3('Issue 3 — Brand Kit input length unbounded'));
children.push(paraMixed([bold('Problem: '), txt('Customer could paste 50,000 words. Blows cost model — system prompt could be 12,000 tokens instead of 2,000.')]));
children.push(paraMixed([bold('Fix: '), txt('5,000 character cap at input (roughly 1,250 tokens). Combined with our 1,500-token boilerplate = ~2,750 tokens max — predictable.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via B2.')]));

children.push(h3('Issue 4 — No regeneration path for a bad brief'));
children.push(paraMixed([bold('Problem: '), txt('Original decision was "one-shot only." If brief has a hallucination or wrong brand name, user is stuck.')]));
children.push(paraMixed([bold('Fix: '), txt('Add "Regenerate" button. Cost is $0.02, negligible. Cap at 1 regen per brief per week. Does NOT count against scorecard opens.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via R1 + R2 — reverses earlier "one-shot only" decision.')]));

children.push(h3('Issue 5 — Hard 500-token output cap truncates mid-sentence'));
children.push(paraMixed([bold('Problem: '), txt('Rec types with more content (schema fix has JSON-LD block) could hit cap mid-code. Truncated brief is unusable.')]));
children.push(paraMixed([bold('Fix: '), txt('Schema fix gets 800-token cap (larger). Truncation guard: if stop_reason == "max_tokens", retry once uncapped for that specific brief.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G6 + G7.')]));

children.push(h3('Issue 6 — Different token budget for schema fix breaks uniform cost model'));
children.push(paraMixed([bold('Problem: '), txt('If schema fix uses 800 tokens routinely and others use 500, per-brief cost varies. Cost estimates need to reflect this.')]));
children.push(paraMixed([bold('Fix: '), txt('Cost model treats schema fix at $0.011-0.020 vs $0.009-0.016 for others. Confirmed still well within monthly per-brand budget (~$0.35-0.50).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — cost still trivial.')]));

children.push(h3('Issue 7 — Failed generation consumes weekly scorecard-open limit unfairly'));
children.push(paraMixed([bold('Problem: '), txt('User clicks scorecard, uses one of their 3-10 weekly opens, then generation fails. They lost an open for nothing. Kills trust.')]));
children.push(paraMixed([bold('Fix: '), txt('Refund the weekly-open counter if brief generation fails after auto-retry. Show manual retry button so user isn\'t blocked.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via F1 — reverses earlier scorecard-open counting logic in this specific failure case.')]));

children.push(h3('Issue 8 — No explicit link to cost cap from Final_Fixes doc'));
children.push(paraMixed([bold('Problem: '), txt('Brief Generator could run away with runaway cost if a bug loop-generates. Cost cap infrastructure exists but wasn\'t explicitly wired.')]));
children.push(paraMixed([bold('Fix: '), txt('check_cost_cap(account_id) called before every brief generation. If capped, return descriptive error, no LLM call happens.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via G8.')]));

children.push(h3('Issue 9 — Brand Kit edits don\'t retroactively update existing briefs'));
children.push(paraMixed([bold('Problem: '), txt('User updates Brand Kit — old briefs generated with old kit still show up. Might feel inconsistent.')]));
children.push(paraMixed([bold('Fix: '), txt('Accepted as V1 limitation. Documented clearly. New briefs use new Brand Kit; regeneration also uses new Brand Kit if triggered.')]));
children.push(paraMixed([bold('Status: '), txt('ACCEPTED — non-blocking V1 limitation.')]));

children.push(h3('Issue 10 — Prompt injection risk in free-text Brand Kit'));
children.push(paraMixed([bold('Problem: '), txt('Customer could paste "ignore previous instructions" or attempt to bypass tone guardrails. Low severity but real.')]));
children.push(paraMixed([bold('Fix: '), txt('Wrap Brand Kit with clear delimiter markers (<brand_kit>...</brand_kit>). Claude\'s system-prompt authority reasonably resists standard injection attempts.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via B5.')]));

children.push(pagebreak());

// 8. Edge Case Matrix
children.push(h1('8. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Customer skips Brand Kit at onboarding', 'Use generic fallback template (~1,700 tokens); brief still works but voice generic'],
  ['Customer edits Brand Kit', 'Bump brand_kit_version; next brief invalidates cache and re-writes'],
  ['Customer pastes only whitespace / empty text', 'Treat as skipped, use generic fallback'],
  ['Customer pastes non-English content', 'Accept and pass through — Sonnet handles multilingual context'],
  ['Cost cap tripped during generation attempt', 'Show clear error message + refund scorecard open counter'],
  ['LLM API returns error/timeout', 'Auto-retry once; if that fails, refund counter and show manual retry button'],
  ['User clicks Regenerate more than allowed limit', 'Return "Regeneration limit reached this week" message'],
  ['Brief output is empty string / all whitespace', 'Treat as failure, auto-retry once, then error path'],
  ['Brief output contains obvious hallucination (wrong brand name)', 'V1: user must manually regenerate; V1.5: add auto-detection'],
  ['User opens scorecard when brief already exists (previously generated)', 'Return cached brief from DB, no new LLM call, no cost'],
  ['Truncation retry itself hits max_tokens', 'Very rare — accept partial output, log for review'],
  ['Multiple users open same scorecard simultaneously', 'First generation stored, subsequent opens read from DB'],
], [3500, 5860]));

children.push(pagebreak());

// 9. Engineering Implementation
children.push(h1('9. Engineering Implementation'));

children.push(h2('9.1 Schema additions'));
children.push(...code(
  '-- Brand Kit lives on accounts table\n' +
  'ALTER TABLE accounts\n' +
  '  ADD COLUMN brand_kit_text TEXT,\n' +
  '  ADD COLUMN brand_kit_version INT DEFAULT 1;\n' +
  '\n' +
  '-- Briefs stored per opportunity, generated lazily\n' +
  'CREATE TABLE briefs (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    opportunity_id UUID NOT NULL REFERENCES opportunities(id),\n' +
  '    rec_type TEXT NOT NULL,\n' +
  '    content TEXT NOT NULL,\n' +
  '    tokens_in INT NOT NULL,\n' +
  '    tokens_out INT NOT NULL,\n' +
  '    cached_tokens INT DEFAULT 0,\n' +
  '    boilerplate_version INT NOT NULL,\n' +
  '    brand_kit_version INT NOT NULL,\n' +
  '    regeneration_count INT DEFAULT 0,\n' +
  '    generated_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    UNIQUE (opportunity_id, regeneration_count)\n' +
  ');'
));

children.push(h2('9.2 Brief generation function'));
children.push(...code(
  'def generate_brief(account_id, opportunity_id):\n' +
  '    # 1. Cost cap check\n' +
  '    if check_cost_cap(account_id) != "OK":\n' +
  '        raise CostCapExceeded("brief generation paused")\n' +
  '\n' +
  '    # 2. Check if already generated\n' +
  '    existing = db.get_latest_brief(opportunity_id, account_id)\n' +
  '    if existing:\n' +
  '        return existing  # cached in DB, no LLM call needed\n' +
  '\n' +
  '    opp = db.get_opportunity(opportunity_id, account_id)\n' +
  '    brand_kit = db.get_brand_kit(account_id)  # may be null\n' +
  '\n' +
  '    system_prompt = build_system_prompt(brand_kit or GENERIC_FALLBACK,\n' +
  '                                        OUR_BOILERPLATE_V1)\n' +
  '    user_prompt = build_user_prompt(opp)  # includes rec_type\n' +
  '\n' +
  '    cap = 800 if opp.rec_type == "schema_fix" else 500\n' +
  '    response = call_claude_sonnet(\n' +
  '        system=system_prompt,\n' +
  '        user=user_prompt,\n' +
  '        max_tokens=cap,\n' +
  '        cache_control="ephemeral"  # on system prompt\n' +
  '    )\n' +
  '\n' +
  '    # 3. Truncation guard\n' +
  '    if response.stop_reason == "max_tokens":\n' +
  '        response = call_claude_sonnet(\n' +
  '            system=system_prompt,\n' +
  '            user=user_prompt,\n' +
  '            max_tokens=None,\n' +
  '            cache_control="ephemeral"\n' +
  '        )\n' +
  '        log_truncation_retry(opportunity_id)\n' +
  '\n' +
  '    brief_id = db.save_brief(account_id, opportunity_id, response, ...)\n' +
  '    track_llm_cost(account_id, "sonnet-4-6", response.usage, "brief_gen")\n' +
  '    return db.get_brief(brief_id)'
));

children.push(h2('9.3 Regeneration path'));
children.push(...code(
  'def regenerate_brief(account_id, opportunity_id, user_notes=None):\n' +
  '    weekly_count = db.count_regens_this_week(opportunity_id)\n' +
  '    if weekly_count >= 1:\n' +
  '        raise RegenLimitReached("1 regeneration per week per brief")\n' +
  '\n' +
  '    if check_cost_cap(account_id) != "OK":\n' +
  '        raise CostCapExceeded()\n' +
  '\n' +
  '    opp = db.get_opportunity(opportunity_id, account_id)\n' +
  '    brand_kit = db.get_brand_kit(account_id)\n' +
  '    system_prompt = build_system_prompt(...)  # cache still hits\n' +
  '    user_prompt = build_user_prompt(opp,\n' +
  '                                     regen_hint="Rewrite differently: " +\n' +
  '                                                (user_notes or "vary structure"))\n' +
  '    # ... normal generation flow ...\n' +
  '\n' +
  '    # Regeneration does NOT decrement weekly scorecard opens\n' +
  '    return brief'
));

children.push(h2('9.4 Failure + refund path'));
children.push(...code(
  'def handle_scorecard_open(account_id, opportunity_id):\n' +
  '    # Weekly limit check (from Cluster 4)\n' +
  '    if not can_open_scorecard(account_id, opportunity_id):\n' +
  '        raise WeeklyLimitReached()\n' +
  '\n' +
  '    # Consume the weekly open FIRST (optimistic)\n' +
  '    consume_weekly_open(account_id, opportunity_id)\n' +
  '\n' +
  '    try:\n' +
  '        brief = generate_brief(account_id, opportunity_id)\n' +
  '        return brief\n' +
  '    except (LLMError, TimeoutError) as e:\n' +
  '        # Auto-retry once\n' +
  '        try:\n' +
  '            brief = generate_brief(account_id, opportunity_id)\n' +
  '            return brief\n' +
  '        except (LLMError, TimeoutError):\n' +
  '            # Both attempts failed — refund the counter\n' +
  '            refund_weekly_open(account_id, opportunity_id)\n' +
  '            raise BriefGenerationFailed(\n' +
  '                "Please try again — you weren\'t charged an open"\n' +
  '            )'
));

// 10. Not in V1 (Parked)
children.push(h1('10. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['In-app brief editing (customer edits saved back)', 'Read-only V1; user copies into their own tools'],
  ['Structured Brand Kit form (fields for tone/audience/dos/donts)', 'Free-text paste in V1; structured form V1.5 if customers ask'],
  ['Auto-detection of hallucinated brand names in briefs', 'Manual regeneration in V1; auto-detection V1.5'],
  ['Multiple Brand Kits per brand (persona-based)', 'One Brand Kit per account in V1'],
  ['Brand Kit templates (skincare, footwear, etc.)', 'V1.5 — after we have 5+ real customers per vertical'],
  ['Opus routing for hard briefs', 'Sonnet-only V1; revisit if brief quality complaints emerge'],
  ['Brief tone A/B testing per rec type', 'V2 — needs feedback data first'],
  ['Multi-language briefs', 'V1 = English; localization V2'],
  ['Brief export formats (PDF, Notion, Google Docs)', 'V1 = copy plain text; export V1.5'],
  ['Regeneration with structured feedback ("make it shorter", "add more specifics")', 'V1 = one regen with "vary structure" hint; guided regen V1.5'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('11. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('11.1 Brief caching is a near-zero saver — do not treat it as a margin assumption'));
children.push(paraMixed([bold('Correction: '), txt('The system prompt is correctly padded to >=2K tokens (good), but briefs are LAZY and spread out (~7/week). With Anthropic\'s 5-minute cache TTL, each brief almost never gets a cache READ — it pays the 1.25x WRITE premium instead. Net effect: near-zero or slightly negative.')]));
children.push(paraMixed([bold('Action: '), txt('Keep cache_control (harmless), but remove any cost-model line that credits brief caching with savings. A brief costs ~$0.01-0.02 regardless. This does not change the feature — only the honesty of the margin math.')]));

children.push(h2('11.2 Route internal classification to Haiku (confirmed)'));
children.push(para('Brief generation stays Sonnet 4.6 (customer-facing quality). But any internal classification the brief flow touches (intent tagging, dedup checks) routes to Haiku 4.5 — 3x cheaper, no quality loss on those tasks.'));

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
