// Forum Monitor (V1.5) — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/ForumMonitor_DeepDive.docx';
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
  children: [new TextRun({ text: 'Forum Monitor (V1.5)', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1.5 · Engineering Deep-Dive · Reddit + Quora Continuous Monitoring · Two-Tier Detection with Attribution',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'Forum Monitor turns Reddit and Quora engagement from a hint (V1) into a first-class rec type with ' +
  'continuous monitoring, thread-level scoring, engagement briefs, and attribution. Ships V1.5 after ' +
  'first paying customers validate demand.'
));
children.push(para(
  'The core value: LLMs cite Reddit heavily (Perplexity draws 46.7% of citations from Reddit; ChatGPT ~5%). ' +
  'Getting a customer\'s brand into high-engagement Reddit threads is one of the highest-leverage AEO ' +
  'actions available. But brand-in-Reddit-threads is a competitive space with strict community norms — ' +
  'automated recommendations must be careful.'
));

children.push(...image('forum_pipeline.png', 550, 620,
  'Figure 1. Weekly monitoring pipeline with two-pass filter and tier priority.'));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(paraMixed([
  bold('Reuses from earlier clusters: '),
  txt('Cluster 7 Reddit API integration (rate limits, token bucket, cache). Cluster 4 Opportunity Store schema + scorecard lifecycle. Cluster 6 Brief Generator patterns. Cluster 8 Attribution Tracker (with modified attribution mechanism for forum threads). Cluster 9 Rec Type Registry (registered as \'reddit_engage\' + \'quora_engage\').'),
]));
children.push(...code(
  'Cost per brand (Pro tier estimate at V1.5 launch):\n' +
  '  - Reddit continuous scan (weekly, two-pass): ~$0.02\n' +
  '  - Quora scraping (weekly, Playwright): ~$0.05\n' +
  '  - Sentiment + safety filter (Haiku per thread): ~$0.03\n' +
  '  - LLM analysis for briefs (Sonnet, lazy): ~$0.05\n' +
  '  - Attribution snapshot-and-diff: ~$0.005\n' +
  '  Total: ~$0.16/brand/month\n' +
  '\n' +
  'Cost per brand at Standard tier: ~$0.10 (fewer scorecards)\n' +
  'Cost per brand at Studio/Agency: ~$0.12 (dedup benefits)\n' +
  '\n' +
  'Total impact on tier margins: negligible (~1% margin reduction at Pro)'
));

children.push(pagebreak());

// 3. Two-Tier Thread Detection
children.push(h1('3. Two-Tier Thread Detection'));
children.push(para(
  'Forum Monitor surfaces two distinct types of thread opportunities, each with a different strategic ' +
  'purpose. Understanding both matters for customer expectations and sales conversations.'
));

children.push(...image('forum_tiers.png', 550, 460,
  'Figure 2. Real Acme (shoe brand) examples of Tier A vs Tier B threads.'));

children.push(h2('3.1 Tier A — Competitor Mention Threads (Steal the Citation)'));
children.push(para(
  'Threads that already contain explicit competitor brand names but not the customer\'s. High-signal ' +
  'because LLMs use these threads as authoritative sources — they just don\'t know the customer exists ' +
  'in this context yet.'
));
children.push(makeTable([
  ['Trigger', 'Value'],
  ['Detection criteria', 'Thread contains ≥1 tracked competitor brand name AND customer name absent'],
  ['Priority in weekly quota', 'Fills quota FIRST — Tier B queues behind'],
  ['Attribution reliability', 'HIGH — LLM signal already present, customer just needs to add their name'],
  ['Example', 'Thread: "Brooks vs Hoka for trail running?" (89 comments). Both competitors named. Acme absent.'],
], [2500, 6860]));

children.push(h2('3.2 Tier B — Topic-Relevant Threads (Own the Topic)'));
children.push(para(
  'Threads that are topically relevant to the customer\'s tracked prompts but don\'t mention any specific ' +
  'brand yet. Strategic opportunity — customer can establish authority before competitors do.'
));
children.push(makeTable([
  ['Trigger', 'Value'],
  ['Detection criteria', 'Thread topic matches ≥1 tracked prompt via semantic similarity AND no specific competitor named'],
  ['Priority in weekly quota', 'Queued behind Tier A — surfaces if quota not filled by Tier A'],
  ['Attribution reliability', 'MEDIUM — customer establishes presence, but LLM must eventually cite the thread'],
  ['Example', 'Thread: "Best trail shoes 2026 recommendations?" (47 comments). Topic match. No brands named yet.'],
], [2500, 6860]));

children.push(h2('3.3 Sales Framing (Important for Sales Doc)'));
children.push(paraMixed([
  bold('Customer question: '),
  txt('"Will Forum Monitor find every relevant thread?"'),
]));
children.push(paraMixed([
  bold('Honest answer: '),
  txt('No — we filter aggressively to prevent recommendation flood. Instead, we prioritize thread quality across two strategic dimensions: (Tier A) steal opportunities where competitors are cited but you aren\'t, and (Tier B) topic authority opportunities where you can establish presence first. The trade-off is you see fewer threads but each one is genuinely valuable.'),
]));

children.push(pagebreak());

// 4. Weekly Monitoring Pipeline
children.push(h1('4. Weekly Monitoring Pipeline'));

children.push(h2('4.1 Two-Pass Filter Architecture'));
children.push(para(
  'Reddit and Quora both have significant thread volume. A naive "fetch all threads" approach would hit ' +
  'rate limits and burn cost. The two-pass filter architecture reduces detail-fetch calls by ~80%.'
));

children.push(...code(
  'Pass 1 (cheap, ~30 API calls per subreddit):\n' +
  '  - Fetch thread IDs + basic metadata for last 90 days\n' +
  '  - Basic engagement filter: ≥10 comments AND ≥25 upvotes\n' +
  '  - Recency filter: ≤90 days OR evergreen (≥100 comments AND ≥250 upvotes AND recent activity)\n' +
  '  - Typical filter output: ~30-50 threads per subreddit qualify\n' +
  '\n' +
  'Pass 2 (expensive, only for filtered threads):\n' +
  '  - Fetch full thread content, comments, mod status\n' +
  '  - Sentiment analysis via Haiku\n' +
  '  - Tier A vs Tier B classification (competitor mention detection)\n' +
  '  - Risk Level computation\n' +
  '  - Typical detailed fetch: 5-10 threads per subreddit'
));

children.push(h2('4.2 Sentiment + Safety Filter'));
children.push(para(
  'Not every high-engagement thread is safe to recommend. Threads with predominantly negative sentiment ' +
  '(strong disagreement, downvoted top comments, aggressive moderation) get flagged and excluded from ' +
  'both Tier A and Tier B pools.'
));
children.push(...code(
  'Haiku prompt (per thread):\n' +
  '  Given this Reddit thread (top 5 comments, upvote counts, mod flags),\n' +
  '  classify:\n' +
  '  - Overall sentiment: positive / neutral / negative / controversial\n' +
  '  - Community mood: constructive / hostile / mixed\n' +
  '  - Brand safety risk: low / medium / high\n' +
  '\n' +
  'Exclude if:\n' +
  '  - Sentiment = negative AND community mood = hostile, OR\n' +
  '  - Brand safety risk = high'
));

children.push(h2('4.3 Risk Level Indicator'));
children.push(para(
  'Each qualifying thread gets a Risk Level indicator shown on the scorecard. Customers see the risk ' +
  'before deciding to engage.'
));
children.push(makeTable([
  ['Risk Level', 'Signals', 'What customer sees'],
  ['Low', 'Community rules permit brand discussion, mod activity minimal, general acceptance of authentic engagement', 'Green indicator, standard engagement guidance'],
  ['Medium', 'Community has anti-promotion rules but enforces case-by-case, moderate mod activity', 'Yellow indicator, extra community norms guidance'],
  ['High', 'Strict anti-promotion enforcement, aggressive mod removals, hostile community mood', 'Red indicator, explicit warning: "Engage only with genuine expertise"'],
], [1500, 4200, 3660]));

children.push(pagebreak());

// 5. Attribution Approach
children.push(h1('5. Attribution Approach'));

children.push(h2('5.1 Snapshot-and-Diff Mechanism'));
children.push(para(
  'Attribution for forum engagement is harder than other rec types. A brand mention could appear ' +
  'organically (not from customer), or customer could engage without their name appearing (moderator ' +
  'deletion, buried comment). The snapshot-and-diff approach improves reliability.'
));
children.push(...code(
  'On scorecard creation:\n' +
  '  - Snapshot current thread state: comment count, top 20 comments text hash\n' +
  '  - Record baseline mention count for customer name\n' +
  '  - Record baseline mention count for competitor names\n' +
  '\n' +
  'On day-7 attribution check:\n' +
  '  - Re-fetch thread (if still exists)\n' +
  '  - Diff comments: only NEW comments since snapshot count\n' +
  '  - Check if customer name appears in NEW comments\n' +
  '  - Signal: presence + comment authorship approximation\n' +
  '\n' +
  'On day-28 attribution check:\n' +
  '  - Same as day-7 but with longer window\n' +
  '  - Combine with LLM sample data for prompts semantically tied to thread topic\n' +
  '  - Compute lift on tied prompt visibility'
));

children.push(h2('5.2 Attribution Outcomes'));
children.push(makeTable([
  ['Outcome', 'Meaning'],
  ['Measured — positive lift', 'Brand mention appeared, tied prompt visibility improved. Directional confirmation.'],
  ['Measured — no measurable change', 'Brand mention appeared but tied prompts show no visibility change (<5%). LLM training lag likely.'],
  ['Unmeasurable — thread removed', 'Thread deleted before day-28 check. No attribution possible.'],
  ['Unmeasurable — no new mention', 'Customer likely didn\'t engage OR mention was moderated. Task marked completed but no lift measurement.'],
  ['Attribution with caveat — organic mention detected', 'Brand mention appears but doesn\'t match expected customer authorship pattern. Attribution flagged as "possibly organic — treat with lower confidence."'],
], [3500, 5860]));

children.push(h2('5.3 V1.5 Attribution Limitations (Documented)'));
children.push(makeTable([
  ['Limitation', 'Framing'],
  ['LLM training data lag', 'Reddit comments may not appear in LLM citations for weeks or months. 28-day window captures initial signal only.'],
  ['Comment authorship uncertainty', 'Reddit doesn\'t expose who commented (only usernames). Attribution can\'t definitively prove customer authored the mention.'],
  ['Community backlash risk', 'Customer engagement could backfire (downvotes, bans). We provide guidance but customer responsibility to engage authentically.'],
  ['Multi-language forums', 'V1.5 = English only. Multi-language deferred to V2.'],
], [3200, 6160]));

children.push(pagebreak());

// 6. Community Safety & Risk Indicator
children.push(h1('6. Community Safety & Guidance'));

children.push(h2('6.1 Every Brief Includes'));
children.push(...code(
  '1. Engagement Angle:\n' +
  '   Specific direction customer takes the conversation.\n' +
  '   Example: "Share your Acme Pro 5 experience with focus on\n' +
  '   grip on wet rocks and cushioning at mile 20+"\n' +
  '\n' +
  '2. Talking Points (2-3):\n' +
  '   Specific topics/facts customer should reference.\n' +
  '   NOT AI-generated comment text (avoids AI spam concerns).\n' +
  '\n' +
  '3. Community Norms Note:\n' +
  '   Subreddit-specific rules customer should know.\n' +
  '   Example: "r/UltrarunningNutrition doesn\'t allow overt\n' +
  '   promotion. Frame as personal experience. Disclose\n' +
  '   affiliation only if asked."\n' +
  '\n' +
  '4. Risk Level Indicator + Guidance:\n' +
  '   Low/Medium/High with contextual advice.\n' +
  '\n' +
  '5. Direct Thread Link:\n' +
  '   Deep link to the specific thread for one-click access.'
));

children.push(h2('6.2 What We Do NOT Do'));
children.push(paraMixed([
  bold('We do not generate the customer\'s comment text. '),
  txt('AI-generated Reddit comments feel obvious, damage brand trust, and violate community norms. Briefs give direction, not scripts.'),
]));
children.push(paraMixed([
  bold('We do not recommend engagement in banned or restricted subreddits. '),
  txt('If a subreddit has explicit anti-promotion rules, engagement rec surfaces with High Risk warning or is excluded entirely.'),
]));
children.push(paraMixed([
  bold('We do not track customer\'s Reddit account activity. '),
  txt('Attribution uses only public thread data (comment appearance). We never require customer to link their Reddit account.'),
]));

children.push(pagebreak());

// 7. Worked Example
children.push(h1('7. Worked Example — Acme Weekly Forum Monitor Run'));
children.push(...code(
  '=== Sunday night, weekly Forum Monitor job fires for Acme (Pro tier) ===\n' +
  '\n' +
  'Scope: 4 subreddits (top 3 from Cluster 7 + 1 manual):\n' +
  '  r/running, r/trailrunning, r/AdvancedRunning, r/UltrarunningNutrition\n' +
  '\n' +
  'Pass 1 (fetch thread IDs, apply basic filters):\n' +
  '  r/running: 5,400 threads in 90d → 47 pass engagement filter\n' +
  '  r/trailrunning: 890 threads → 31 pass\n' +
  '  r/AdvancedRunning: 620 threads → 22 pass\n' +
  '  r/UltrarunningNutrition: 340 threads → 15 pass\n' +
  '  Total qualifying: 115 threads\n' +
  '\n' +
  'Pass 2 (full detail + sentiment + tier classification):\n' +
  '  115 threads → Haiku classifies each:\n' +
  '    12 excluded due to negative sentiment or high brand safety risk\n' +
  '    103 threads processed for tier assignment\n' +
  '\n' +
  '  Tier A (competitor mentions found): 18 threads\n' +
  '  Tier B (topic-relevant only): 85 threads\n' +
  '\n' +
  'Cross-customer cap check:\n' +
  '  Of the 103, 4 threads already recommended to 3 other customers this week\n' +
  '  4 threads excluded due to per-thread customer cap\n' +
  '\n' +
  'Scorecard creation for Pro tier (3 weekly quota):\n' +
  '  Slot 1: Tier A "Brooks vs Hoka for trail running?" - 89 comments,\n' +
  '          Risk Level: Low, Impact 82\n' +
  '  Slot 2: Tier A "Best trail shoes 2026?" (47 comments, competitors named),\n' +
  '          Risk Level: Low, Impact 74\n' +
  '  Slot 3: Tier A "Anyone tried Brooks Cascadia?" - 156 comments,\n' +
  '          Risk Level: Medium, Impact 68\n' +
  '\n' +
  'Tier B threads (85 remaining) queued for next week\n' +
  '\n' +
  '=== Customer opens Slot 1 scorecard ===\n' +
  '\n' +
  'Brief displayed:\n' +
  '  Thread: "Brooks vs Hoka for trail running?" (r/trailrunning)\n' +
  '  Type: Tier A (competitor mention)\n' +
  '  Risk Level: Low\n' +
  '  Engagement angle: Share Acme Pro 5 experience with focus on\n' +
  '    grip performance vs Brooks Cascadia and Hoka Speedgoat\n' +
  '  Talking points:\n' +
  '    - Vibram Megagrip performance on wet rock\n' +
  '    - 8mm drop compared to Brooks (7mm) and Hoka (4mm)\n' +
  '    - Weight difference (Acme Pro 5: 285g vs Brooks Cascadia: 305g)\n' +
  '  Community note: r/trailrunning welcomes authentic experience shares.\n' +
  '    Frame as your personal experience — do not compare on price or\n' +
  '    make superlative claims.\n' +
  '\n' +
  'Customer clicks "Fixed" after engaging in the thread\n' +
  '  → Snapshot captures baseline state\n' +
  '  → Day-7 and day-28 attribution jobs scheduled'
));

children.push(pagebreak());

// 8. Locked Decisions Summary
children.push(h1('8. Locked Decisions Summary'));
children.push(makeTable([
  ['#', 'Category', 'Locked Choice'],
  ['S1', 'Source primary', 'Reddit (with vertical-aware adjustment from Brand Kit)'],
  ['S2', 'Source secondary', 'Quora'],
  ['C1', 'Monitoring cadence', 'Weekly for both Reddit and Quora'],
  ['C2', 'Discovery scope', 'Cluster 7 subreddits + top 3 by algorithm + customer manual (max 5 additional)'],
  ['E1', 'Thread eligibility (new)', '≥10 comments AND ≥25 upvotes AND ≤90 days AND competitor OR topic match'],
  ['E2', 'Thread eligibility (evergreen)', 'Any age with ≥100 comments AND ≥250 upvotes AND activity in past 30 days'],
  ['E3', 'Recency window', '90 days for new-thread pool, unbounded for evergreen pool'],
  ['E4', 'Two-pass filter architecture', 'Pass 1 cheap fetch, Pass 2 detailed for filtered threads only'],
  ['T1', 'Tier A detection', 'Competitor brand mentioned + customer absent'],
  ['T2', 'Tier B detection', 'Topic-relevant via semantic similarity, no specific competitor'],
  ['T3', 'Tier priority', 'Tier A fills quota first, Tier B queued'],
  ['Q1', 'Weekly scorecard quota', 'Standard 1, Pro 3, Studio 5/brand, Agency 5/brand'],
  ['SC1', 'Rec surface', 'Own scorecard (V1.5 first-class)'],
  ['SC2', 'Brief format', 'Angle + 2-3 talking points + community norms + Risk Level + direct link'],
  ['SC3', 'AI-generated comment text', 'NEVER — provides direction only'],
  ['A1', 'Attribution mechanism', 'Snapshot-and-diff at day-7 and day-28'],
  ['A2', 'Lift metric', 'LLM visibility on tracked prompts semantically tied to thread topic'],
  ['A3', 'Attribution window', '28 days (with LLM training lag limitation)'],
  ['A4', 'Ambiguous authorship', 'Flag as "possibly organic" with lower confidence'],
  ['SAFE1', 'Sentiment filter', 'Exclude negative sentiment + hostile community threads'],
  ['SAFE2', 'Brand safety filter', 'Exclude high-risk threads (strict anti-promotion + hostile mods)'],
  ['SAFE3', 'Risk Level indicator', 'Low/Medium/High shown on every scorecard'],
  ['CD1', 'Cross-customer cap', 'Max 3 different customers per thread per week'],
  ['CD2', 'Data storage', 'Metadata only. Thread content pulled live at scorecard-open time'],
  ['CD3', 'Rate limiting', 'Global limiter with per-customer priority queue'],
  ['CD4', 'ToS compliance', 'Read-only scraping, authentic engagement guidance'],
  ['ML1', 'Multi-language', 'English only V1.5, multi-language V2'],
  ['ML2', 'Community education', 'Every brief includes community norms guidance'],
], [500, 1500, 7360]));

children.push(pagebreak());

// 9. STRESS TEST
children.push(h1('9. STRESS TEST — Issues Found + Fixes Applied'));
children.push(small('20 gaps found across two rounds of stress testing. 17 resolved, 3 documented as V1.5 limitations.'));

children.push(h3('Issue 1 — Reddit-primary bias against vertical-specific patterns'));
children.push(paraMixed([bold('Fix: '), txt('Vertical-aware weighting from Brand Kit at onboarding. B2B tech shifts weight to Quora + Stack Exchange.')]));

children.push(h3('Issue 2 — Daily Quora monitoring wastes cost'));
children.push(paraMixed([bold('Fix: '), txt('Weekly for both Reddit AND Quora. Matches engagement cadence.')]));

children.push(h3('Issue 3 — "Top 3 subreddits" — top by what metric?'));
children.push(paraMixed([bold('Fix: '), txt('Reuse Cluster 7 ranking algorithm (relevance 60% + subscribers 25% + activity 15%). Customer can add max 5 manual.')]));

children.push(h3('Issue 4 — Engagement thresholds don\'t scale to niche subreddits'));
children.push(paraMixed([bold('Fix: '), txt('Two-tier eligibility. New threads use absolute thresholds. Evergreen threads have their own criteria (≥100 comments, ≥250 upvotes, recent activity).')]));

children.push(h3('Issue 5 — 60-day recency cutoff misses evergreen threads'));
children.push(paraMixed([bold('Fix: '), txt('Extended to 90 days for new-thread pool. Evergreen threads unbounded age.')]));

children.push(h3('Issue 6 — Fallback when customer has no tracked competitors'));
children.push(paraMixed([bold('Fix: '), txt('Fallback to customer topic keywords from Brand Kit. Tier B still fires without competitor names required.')]));

children.push(h3('Issue 7 — Reddit scorecards competing with other rec types for weekly limit'));
children.push(paraMixed([bold('Fix: '), txt('Separate weekly quota for Reddit engage rec type. Doesn\'t count against main scorecard budget.')]));

children.push(h3('Issue 8 — Reddit thread deleted before attribution measurement'));
children.push(paraMixed([bold('Fix: '), txt('Mark attribution as unmeasurable_thread_removed. Task still counts as completed customer action.')]));

children.push(h3('Issue 9 — Ambiguous authorship of brand mention'));
children.push(paraMixed([bold('Fix: '), txt('Snapshot-and-diff: capture baseline thread state, check NEW comments since scorecard creation only. Flag "possibly organic" if pattern doesn\'t match expected.')]));

children.push(h3('Issue 10 — Metadata-only conflicts with "include competitor context"'));
children.push(paraMixed([bold('Fix: '), txt('Live-pull competitor context at scorecard-open time, don\'t persist. ToS-compliant, still useful.')]));

children.push(h3('Issue 11 — 28-day attribution window vs LLM training lag'));
children.push(paraMixed([bold('V1.5 approach: '), txt('DOCUMENTED as fundamental limitation. UI copy: "Reddit engagement lifts visibility over time — measured impact reflects only the first 28 days."')]));

children.push(h3('Issue 12 — Customer engagement getting downvoted or banned'));
children.push(paraMixed([bold('Fix: '), txt('Risk Level indicator + community norms guidance in every brief. Explicit warning for high-risk subreddits.')]));

children.push(h3('Issue 13 — 90-day recency window increases scan volume'));
children.push(paraMixed([bold('Fix: '), txt('Two-pass filter architecture. Pass 1 cheap fetch (thread IDs + engagement counts). Pass 2 detailed only for filtered threads. Reduces detail calls ~80%.')]));

children.push(h3('Issue 14 — Weekly monitoring means fresh viral threads take 7 days to surface'));
children.push(paraMixed([bold('V1.5 approach: '), txt('ACCEPTED tradeoff. Engagement threads stay active for weeks. Fresh viral captured in next weekly run.')]));

children.push(h3('Issue 15 — Two-tier detection could flood scorecards'));
children.push(paraMixed([bold('Fix: '), txt('Tier A fills quota first. Tier B queues for next week if Tier A fills quota.')]));

children.push(h3('Issue 16 — Multi-language forum monitoring'));
children.push(paraMixed([bold('V2 deferral: '), txt('DOCUMENTED. English only V1.5. Multi-language V2.')]));

children.push(h3('Issue 17 — Locked threads still valid for attribution'));
children.push(paraMixed([bold('Fix: '), txt('No special handling. Locked threads count. Only deleted threads unmeasurable.')]));

children.push(h3('Issue 18 — Brand safety in controversial threads'));
children.push(paraMixed([bold('Fix: '), txt('Sentiment analysis via Haiku. Exclude negative sentiment + hostile mood threads.')]));

children.push(h3('Issue 19 — Cross-pollination across customers in same vertical'));
children.push(paraMixed([bold('Fix: '), txt('Max 3 customers per thread per week. Prevents community flagging.')]));

children.push(h3('Issue 20 — Risk indicator for engagement recommendations'));
children.push(paraMixed([bold('Fix: '), txt('Every scorecard shows Risk Level (Low/Medium/High) with explicit warning for high-risk.')]));

children.push(pagebreak());

// 10. Edge Case Matrix
children.push(h1('10. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Customer has 0 tracked competitors', 'Fallback to topic keywords from Brand Kit; Tier B still fires'],
  ['Subreddit becomes private or restricted', 'Skip subreddit in that run, log for review'],
  ['Reddit thread deleted between scorecard creation and day-7 check', 'Mark unmeasurable_thread_removed; task counts as completed'],
  ['Thread locked but not deleted between checks', 'Attribution proceeds normally; locked doesn\'t affect LLM citation'],
  ['Customer engages but comment moderated/hidden', 'Snapshot-and-diff may miss it; flag as "possibly did not appear" for review'],
  ['Brand mention appears in thread without customer engagement', 'Flag as "possibly organic" with lower confidence tier'],
  ['Two competitors mentioned + customer already mentioned once', 'Not eligible for Tier A (customer already present)'],
  ['Thread has negative sentiment but topic is valuable', 'Excluded to protect brand safety; may re-surface if sentiment changes'],
  ['Same thread eligible for multiple customer accounts', 'Cross-customer cap enforced: max 3 per week'],
  ['Quora scraping fails (rate limit, layout change)', 'Fall back to Reddit-only for that week; log for engineering'],
  ['Customer\'s Brand Kit changes vertical mid-year', 'Re-run vertical detection; adjust Reddit/Quora weighting for future runs'],
  ['Standard tier customer with 1 weekly quota but 3 high-value Tier A threads', 'Slot 1 = highest impact Tier A. Slots 2-3 queued for next 2 weeks.'],
  ['Weekly quota unused (no qualifying threads found)', 'No scorecard created. Quota does NOT carry over.'],
  ['Customer un-adds a competitor mid-week', 'Threads referencing removed competitor auto-archive; new detection excludes'],
  ['Thread has ≥100 comments but posted 6 months ago (evergreen check)', 'Eligible if activity in last 30 days AND upvotes ≥250'],
], [3500, 5860]));

children.push(pagebreak());

// 11. Engineering Implementation
children.push(h1('11. Engineering Implementation'));

children.push(h2('11.1 Schema Additions'));
children.push(...code(
  '-- Forum thread scan tracking\n' +
  'CREATE TABLE forum_scan_runs (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    started_at TIMESTAMPTZ DEFAULT NOW(),\n' +
  '    completed_at TIMESTAMPTZ,\n' +
  '    source TEXT NOT NULL,  -- reddit / quora\n' +
  '    threads_scanned INT DEFAULT 0,\n' +
  '    threads_qualified INT DEFAULT 0,\n' +
  '    threads_excluded_sentiment INT DEFAULT 0,\n' +
  '    threads_excluded_safety INT DEFAULT 0\n' +
  ');\n' +
  '\n' +
  '-- Cached thread metadata (never full content — metadata only)\n' +
  'CREATE TABLE forum_thread_metadata (\n' +
  '    thread_id TEXT PRIMARY KEY,  -- source-specific ID\n' +
  '    source TEXT NOT NULL,\n' +
  '    subreddit TEXT,\n' +
  '    thread_url TEXT NOT NULL,\n' +
  '    title TEXT NOT NULL,\n' +
  '    comment_count INT NOT NULL,\n' +
  '    upvote_count INT NOT NULL,\n' +
  '    posted_at TIMESTAMPTZ,\n' +
  '    last_activity_at TIMESTAMPTZ,\n' +
  '    sentiment TEXT,  -- positive / neutral / negative / controversial\n' +
  '    community_mood TEXT,\n' +
  '    brand_safety_risk TEXT,\n' +
  '    tier TEXT,  -- a / b\n' +
  '    competitors_mentioned TEXT[],\n' +
  '    is_evergreen BOOLEAN DEFAULT FALSE,\n' +
  '    last_updated_at TIMESTAMPTZ DEFAULT NOW()\n' +
  ');\n' +
  '\n' +
  '-- Attribution snapshots (snapshot-and-diff mechanism)\n' +
  'CREATE TABLE forum_attribution_snapshots (\n' +
  '    id UUID PRIMARY KEY,\n' +
  '    task_id UUID NOT NULL REFERENCES tasks(id),\n' +
  '    thread_id TEXT NOT NULL,\n' +
  '    snapshot_type TEXT NOT NULL,  -- baseline / day_7 / day_28\n' +
  '    baseline_comment_count INT,\n' +
  '    baseline_top_comments_hash TEXT,  -- hash of top 20 comment texts\n' +
  '    customer_name_mentions INT DEFAULT 0,\n' +
  '    competitor_name_mentions INT DEFAULT 0,\n' +
  '    snapshot_taken_at TIMESTAMPTZ DEFAULT NOW()\n' +
  ');\n' +
  '\n' +
  '-- Cross-customer thread recommendation tracking\n' +
  'CREATE TABLE forum_thread_recommendations (\n' +
  '    thread_id TEXT NOT NULL,\n' +
  '    account_id UUID NOT NULL,\n' +
  '    brand_id UUID NOT NULL,\n' +
  '    week_of DATE NOT NULL,\n' +
  '    PRIMARY KEY (thread_id, account_id, brand_id, week_of)\n' +
  ');'
));

children.push(h2('11.2 Weekly Job Orchestration'));
children.push(...code(
  'def run_weekly_forum_monitor():\n' +
  '    """Runs Sunday nights. Scans, filters, tier-assigns, creates scorecards."""\n' +
  '    run = db.start_scan_run(source="reddit")\n' +
  '\n' +
  '    for subreddit in get_all_customer_subreddits():\n' +
  '        # Pass 1: cheap fetch\n' +
  '        thread_ids = reddit_api.fetch_thread_ids_last_90d(subreddit)\n' +
  '        qualified = []\n' +
  '        for tid in thread_ids:\n' +
  '            meta = reddit_api.fetch_basic_metadata(tid)  # cheap\n' +
  '            if not meets_eligibility(meta):  # new or evergreen criteria\n' +
  '                continue\n' +
  '            qualified.append((tid, meta))\n' +
  '\n' +
  '        # Pass 2: detailed fetch only for qualified\n' +
  '        for tid, meta in qualified:\n' +
  '            details = reddit_api.fetch_full_thread(tid)\n' +
  '            sentiment = classify_sentiment_haiku(details)\n' +
  '            if sentiment.excluded():\n' +
  '                db.log_exclusion(run.id, tid, sentiment.reason)\n' +
  '                continue\n' +
  '            tier = classify_tier(details, get_tracked_competitors_for_subreddit(subreddit))\n' +
  '            risk = compute_risk_level(subreddit, details)\n' +
  '            db.save_thread_metadata(tid, subreddit, tier, risk, sentiment)\n' +
  '\n' +
  '    # Match threads to customers, create scorecards respecting quotas\n' +
  '    for account_id, brand_id in get_all_active_brands():\n' +
  '        create_scorecards_for_brand(account_id, brand_id)\n' +
  '\n' +
  '    db.complete_scan_run(run.id)'
));

children.push(h2('11.3 Scorecard Creation with Tier Priority'));
children.push(...code(
  'def create_scorecards_for_brand(account_id, brand_id):\n' +
  '    quota = get_weekly_forum_quota(account_id)\n' +
  '    tracked_competitors = get_tracked_competitors(brand_id)\n' +
  '\n' +
  '    # Fetch Tier A candidates first\n' +
  '    tier_a_candidates = db.query("""\n' +
  '        SELECT * FROM forum_thread_metadata\n' +
  '        WHERE tier = \'a\'\n' +
  '          AND competitors_mentioned && %s  -- overlaps with tracked\n' +
  '          AND thread_id NOT IN (\n' +
  '            SELECT thread_id FROM forum_thread_recommendations\n' +
  '            WHERE account_id = %s AND brand_id = %s\n' +
  '          )\n' +
  '        ORDER BY compute_impact_score(...) DESC\n' +
  '        LIMIT %s\n' +
  '    """, tracked_competitors, account_id, brand_id, quota)\n' +
  '\n' +
  '    # Cross-customer cap: exclude if 3+ customers already have this thread this week\n' +
  '    tier_a_candidates = filter_by_cross_customer_cap(tier_a_candidates)\n' +
  '\n' +
  '    scorecards_created = []\n' +
  '    for candidate in tier_a_candidates[:quota]:\n' +
  '        opp = create_opportunity(account_id, brand_id, "reddit_engage",\n' +
  '                                  candidate, tier="a")\n' +
  '        db.record_thread_recommendation(candidate.thread_id, account_id, brand_id)\n' +
  '        scorecards_created.append(opp)\n' +
  '\n' +
  '    remaining_quota = quota - len(scorecards_created)\n' +
  '    if remaining_quota > 0:\n' +
  '        tier_b_candidates = fetch_tier_b_candidates(brand_id, tracked_topics(brand_id))\n' +
  '        tier_b_candidates = filter_by_cross_customer_cap(tier_b_candidates)\n' +
  '        for candidate in tier_b_candidates[:remaining_quota]:\n' +
  '            opp = create_opportunity(account_id, brand_id, "reddit_engage",\n' +
  '                                      candidate, tier="b")\n' +
  '            db.record_thread_recommendation(candidate.thread_id, account_id, brand_id)\n' +
  '\n' +
  '    return scorecards_created'
));

children.push(pagebreak());

// 12. V1.5 Upgrade Path
children.push(h1('12. V1.5 Upgrade Path'));
children.push(makeTable([
  ['#', 'V1.5 Upgrade', 'What it does'],
  ['U1', 'Full Forum Monitor cluster ships', 'Reddit + Quora continuous monitoring with two-tier detection, attribution, community safety'],
  ['U2', 'Additional forum sources', 'Hacker News, Stack Exchange, industry-specific forums added per vertical'],
  ['U3', 'Auto-verification for engagement', 'Optional: customer can link Reddit account for definitive authorship attribution'],
  ['U4', 'Multi-language support', 'Beyond English (Reddit and Quora both have significant non-English communities)'],
  ['U5', 'LLM training data sync detection', 'Detect when a customer\'s Reddit engagement appears in LLM training via re-sampling'],
  ['U6', 'Real-time notification for viral threads', 'Break the weekly cadence for genuinely viral threads (bypass weekly wait)'],
  ['U7', 'Comment draft generation (optional, paid regen)', 'Customer can request a full draft comment for high-value threads (with clear AI-generated disclosure)'],
], [500, 3500, 5360]));

// 13. Not in V1.5 (Parked)
children.push(h1('13. Not in V1.5 (Parked to V2)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['Multi-language forums (non-English)', 'V1.5 = English only. Multi-language V2.'],
  ['Real-time thread monitoring (bypass weekly wait)', 'V1.5 = weekly. Real-time V2 for viral opportunity capture.'],
  ['Additional forum sources beyond Reddit + Quora', 'HN, Stack Exchange, industry forums V2.'],
  ['Auto-verification via Reddit account linking', 'Privacy + technical complexity. V2 optional feature.'],
  ['ML-based tier classification (replaces rule-based)', 'V2 — after 6+ months of manual tier accuracy data'],
  ['Full comment draft generation', 'V2 opt-in feature with explicit AI-generated disclosure'],
  ['Customer-specific engagement history tracking', 'V2 — requires linking Reddit/Quora accounts'],
  ['Cross-thread narrative arc detection', 'V2 — sophisticated pattern detection'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('14. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. Global changes live in DECISION_LOG.md.'));
children.push(makeTable([
  ['Change', 'Detail'],
  ['Forum Monitor confirmed V1.5 (no change)', 'The final review confirmed this cluster stays V1.5. At V1, Reddit is only a directional hint inside Prompt Discovery (no scorecard, no attribution). Do NOT market "Reddit monitoring" at V1 launch — it is not present.'],
  ['Ships alongside the 9-LLM + Shopify V1.5 wave', 'Forum Monitor, the 9-LLM expansion (adds Copilot back + Grok/DeepSeek/AI Overviews/AI Mode), Shopify + Search Console integrations all land in the V1.5 wave. Sequence them together.'],
  ['Launch positioning note', 'Per the adversarial review: two of the four originally-claimed moats (Reddit monitoring, attribution) are NOT real at V1. Lead V1 marketing with the genuine edge — daily 4-LLM tracking + per-LLM specific recommendations — not Reddit or attribution.'],
], [3200, 6160]));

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
