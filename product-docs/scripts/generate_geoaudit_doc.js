// GEO Audit Engine + Cannibalization Detector — Deep Dive
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
  PageBreak, ImageRun,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/GEOAudit_DeepDive.docx';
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
  children: [new TextRun({ text: 'GEO Audit Engine + Cannibalization Detector', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO V1 · Engineering Deep-Dive · Bulk Scan + Entity Check + llms.txt + Cannibalization',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. What This Feature Is
children.push(h1('1. What This Feature Is'));
children.push(para(
  'GEO Audit scores each of a customer\'s own pages 0-100 across 6 dimensions, split into a free bulk scan ' +
  '(5 dimensions) and a capped, on-demand entity check (1 dimension). Powers Site Health and Issues tabs. ' +
  'Cannibalization Detector finds pages competing against each other and recommends a fix.'
));
children.push(makeTable([
  ['Component', 'Role', 'Cost'],
  ['Bulk Scan', 'Crawlability, Schema, Structure, Authority, Freshness — 5 dimensions', '~$0.001/URL, rule-based'],
  ['Entity Check', 'Does the page clearly name the brand/product? 1 LLM-based dimension', '~$0.0025/page, capped, on-demand'],
  ['llms.txt Generator', 'Auto-generated markdown file listing key pages for AI crawlers', 'Free — templated from crawl metadata'],
  ['Cannibalization Detector', 'Finds own pages competing for the same query', 'Reuses embeddings + citation data'],
], [2800, 4900, 1660]));

// 2. Shared Foundation
children.push(h1('2. Shared Foundation'));
children.push(para(
  'Reuses the existing Playwright crawler (already built for GEO Audit\'s own-site crawling) and the ' +
  'Opportunity Store from RecEngineCore_DeepDive.docx for impact-based prioritization.'
));
children.push(...code(
  'Inputs:\n' +
  '  - Existing Playwright crawler (site rendering)\n' +
  '  - Opportunity Store (impact_score ranking, from Cluster 4)\n' +
  '  - OpenAI embeddings (text-embedding-3-small) for content similarity\n' +
  '\n' +
  'Trigger: On-demand only — user clicks "Run Audit" button\n' +
  'No automatic weekly/daily schedule in V1'
));

children.push(...image('geoaudit_pipeline.png', 550, 500,
  'Figure 1. GEO Audit on-demand pipeline — bulk scan is free, entity check is capped and prioritized.'));

children.push(pagebreak());

// 3. Bulk Scan Engine
children.push(h1('3. Bulk Scan Engine'));
children.push(para('5 dimensions, all rule-based parsing. No LLM calls. Runs on every URL up to the tier\'s limit.'));

children.push(h2('3.1 Five Dimensions'));
children.push(makeTable([
  ['Dimension', 'Weight', 'What it checks'],
  ['Crawlability', '20%', 'robots.txt allows access, HTTP status codes, response time'],
  ['Schema', '20%', 'JSON-LD presence, valid Product/Article/FAQPage markup'],
  ['Structure', '20%', 'H1/H2/H3 hierarchy, list usage, table presence for comparisons'],
  ['Authority', '15%', 'Word count, external references, publish date presence'],
  ['Freshness', '10%', 'Last-modified header, dates found in content'],
  ['(Entities — separate, see Section 4)', '15%', 'Reserved weight — only computed on-demand'],
], [2200, 1200, 5960]));

children.push(h2('3.2 URL Limits and Cost per Tier'));
children.push(makeTable([
  ['Tier', 'Bulk scan URLs', 'Cost'],
  ['Standard ($29)', '600', '~$0.60'],
  ['Pro ($59)', '1,000', '~$1.00'],
  ['Studio ($149, 5 brands)', '3,000 total', '~$3.00'],
  ['Agency ($299, 10 brands)', '6,000 total', '~$6.00'],
], [3000, 3000, 3360]));

children.push(h2('3.3 URL Selection Strategy'));
children.push(paraMixed([
  bold('Locked: '),
  txt('Sitemap URLs + cited URLs (from citation tracking), deduplicated. Prioritizes pages that matter most for AEO — pages LLMs already cite plus pages listed in the sitemap.'),
]));

children.push(pagebreak());

// 4. Entity Check
children.push(h1('4. Entity Check'));
children.push(para(
  'The one LLM-based dimension. Determines whether a page clearly identifies the brand/product by name — ' +
  'the single factor most tied to actual citation likelihood, separate from technical page quality.'
));

children.push(h2('4.1 Why It\'s Separate from Bulk Scan'));
children.push(para(
  'A page can score well on all 5 bulk dimensions and still fail to get cited because it never names the ' +
  'brand clearly (e.g., "our premium trail runner" instead of "Acme Pro 5"). Entity Check is the only ' +
  'dimension that catches this — and it requires actual language understanding, not pattern matching.'
));

children.push(h2('4.2 Trigger and Prioritization'));
children.push(makeTable([
  ['Aspect', 'Locked choice'],
  ['Trigger', 'Only when GEO Audit runs on-demand — never automatic/background'],
  ['Cap per tier', 'Standard 50/mo · Pro 100/mo · Studio 250/mo total · Agency 500/mo total'],
  ['Prioritization at cap', 'Auto-prioritize pages tied to top-ranked Opportunities (impact_score DESC) — Option C'],
  ['Model', 'Claude Haiku 4.5 (cheap, sufficient for entity extraction)'],
  ['Cost per check', '~$0.0025/page'],
], [3000, 6360]));

children.push(h2('4.3 What It Produces'));
children.push(...code(
  'Example Issues tab output after Entity Check:\n' +
  '\n' +
  '  Page: acmecorp.com/blog/trail-guide\n' +
  '  Entity Score: 35/100\n' +
  '  Finding: "Acme" mentioned once in footer only. Product name\n' +
  '           "Acme Pro 5" never appears in body text.\n' +
  '  Fix: Add product name explicitly in first 200 words and in\n' +
  '       at least one H2 heading.'
));

children.push(pagebreak());

// 5. llms.txt Generation
children.push(h1('5. llms.txt Generation'));
children.push(para(
  'Auto-generated markdown file at the site root listing key pages with short descriptions — a curated ' +
  'cheat sheet for AI crawlers. Emerging standard, adopted by several AEO-category competitors.'
));

children.push(h2('5.1 How It Works'));
children.push(...code(
  'On each GEO Audit run:\n' +
  '  1. Take all bulk-scanned URLs\n' +
  '  2. Rank by Authority + Freshness score (best content first)\n' +
  '  3. Extract title + meta description (already in crawl data — no new fetch)\n' +
  '  4. Template into llms.txt markdown format\n' +
  '  5. Provide as downloadable file for customer to upload to their site root\n' +
  '\n' +
  'Cost: $0 — pure templating, no LLM call, reuses existing crawl metadata'
));

children.push(h2('5.2 Locked Decisions'));
children.push(makeTable([
  ['Decision', 'Locked choice'],
  ['Generation trigger', 'Automatic — refreshed every time GEO Audit runs'],
  ['Delivery', 'Downloadable file in Site Health tab; customer uploads manually to their server'],
  ['Content source', 'Title + meta description from crawl data (no extra LLM call)'],
], [3500, 5860]));

children.push(pagebreak());

// 6. Cannibalization Detector
children.push(h1('6. Cannibalization Detector'));
children.push(para('Finds two or more of the customer\'s own pages competing for the same query or topic.'));

children.push(h2('6.1 Detection Triggers'));
children.push(...image('geoaudit_cannibalization.png', 550, 400,
  'Figure 2. Two independent triggers — either fires the detector.'));

children.push(makeTable([
  ['Trigger', 'Condition'],
  ['A: Citation overlap', '2+ of your own pages cited for the same tracked query'],
  ['B: Content overlap', 'Embedding similarity ≥ 0.85 between 2 of your own pages'],
], [2500, 6860]));

children.push(h2('6.2 Content Similarity Method'));
children.push(paraMixed([
  bold('Locked: '),
  txt('OpenAI text-embedding-3-small. Cost: ~$0.02/million tokens — for 100 pages × 1,500 tokens each = 150k tokens = ~$0.003/brand. Negligible.'),
]));

children.push(h2('6.3 Minimum Content Length'));
children.push(paraMixed([
  bold('Locked: '),
  txt('300 words minimum per page to qualify for comparison. Skips thin pages (product listings, category pages with little text) that would produce false positives.'),
]));

children.push(h2('6.4 Recommendation — All 3 Options Shown'));
children.push(makeTable([
  ['Option', 'When to use', 'What it does'],
  ['Consolidate', 'One page is clearly stronger', '301 redirect the weaker page to the stronger one'],
  ['Differentiate', 'Both pages have value but overlap too much', 'Rewrite one page to target a different angle/audience'],
  ['Dismiss', 'User judges pages actually serve different purposes', 'No action; opportunity archived'],
], [2000, 3000, 4360]));

children.push(pagebreak());

// 7. Worked Example
children.push(h1('7. Worked Example — Acme Demo Data'));
children.push(...code(
  '=== GEO Audit run for Acme (Pro tier) ===\n' +
  '\n' +
  'Bulk Scan (1,000 URL limit, 47 URLs actually crawled):\n' +
  '  acmecorp.com/blog/trail-guide      → Crawl 90, Schema 20, Structure 65, Authority 30, Fresh 80\n' +
  '                                       Bulk avg (weighted): 52/100\n' +
  '  acmecorp.com/products/pro-5        → Crawl 95, Schema 80, Structure 70, Authority 60, Fresh 90\n' +
  '                                       Bulk avg (weighted): 79/100\n' +
  '\n' +
  'llms.txt generated automatically:\n' +
  '  # Acme Corp — Key Pages\n' +
  '  - /products/pro-5: "Acme Pro 5 — trail running shoe with all-terrain grip"\n' +
  '  - /blog/trail-guide: "Complete guide to trail running shoe selection"\n' +
  '\n' +
  'Entity Check prioritization (100/month cap, Opportunity Store ranks trail-guide\n' +
  'as tied to the highest-impact opportunity):\n' +
  '  acmecorp.com/blog/trail-guide → Entity Check runs first\n' +
  '  Result: Entity Score 35/100 — "Acme" only in footer, no product name in body\n' +
  '  Full score updates: 52 → 48/100 (entity dimension pulls it down)\n' +
  '\n' +
  'Cannibalization Detector:\n' +
  '  Citation overlap found: both /blog/trail-guide and /blog/best-trail-shoes-2026\n' +
  '  cited for query "best trail running shoes"\n' +
  '  Embedding similarity: 0.87 (above 0.85 threshold)\n' +
  '  Both pages > 300 words → qualifies\n' +
  '  Recommendation: Consolidate — /best-trail-shoes-2026 has higher authority score,\n' +
  '  redirect /trail-guide to it.'
));

// 8. Locked Decisions
children.push(h1('8. Locked Decisions'));
children.push(makeTable([
  ['#', 'Decision', 'Locked Choice'],
  ['A1', 'Bulk scan dimensions', '5: Crawlability, Schema, Structure, Authority, Freshness'],
  ['A2', 'Bulk scan cost model', 'Rule-based parsing, no LLM, ~$0.001/URL (crawl compute only)'],
  ['A3', 'Bulk scan cadence', 'On-demand only — no automatic weekly/daily schedule'],
  ['A4', 'URL selection strategy', 'Sitemap + cited URLs, deduplicated'],
  ['A5', 'Bulk scan URL limits', 'Standard 600 · Pro 1,000 · Studio 3,000 total · Agency 6,000 total'],
  ['E1', 'Entity Check trigger', 'Only on-demand when GEO Audit runs — never automatic'],
  ['E2', 'Entity Check cap', 'Standard 50/mo · Pro 100/mo · Studio 250/mo total · Agency 500/mo total'],
  ['E3', 'Entity Check prioritization at cap', 'Auto-prioritize by Opportunity Store impact_score ranking (Option C)'],
  ['E4', 'Entity Check model', 'Claude Haiku 4.5'],
  ['L1', 'llms.txt generation', 'Automatic, refreshed every audit run, $0 cost'],
  ['L2', 'llms.txt delivery', 'Downloadable file, customer uploads manually'],
  ['C1', 'Cannibalization trigger', 'Citation overlap OR content overlap ≥0.85 — either fires'],
  ['C2', 'Content similarity method', 'OpenAI text-embedding-3-small'],
  ['C3', 'Minimum content length', '300 words per page to qualify'],
  ['C4', 'Recommendation format', 'Show all 3 options: Consolidate, Differentiate, Dismiss'],
], [500, 3800, 5060]));

children.push(pagebreak());

// 9. STRESS TEST
children.push(h1('9. STRESS TEST — Issues Found + Fixes Applied'));

children.push(h3('Issue 1 — Entity Check cap hit mid-audit, which pages get skipped?'));
children.push(paraMixed([bold('Problem: '), txt('Customer runs audit on 100 pages, but only has 20 entity checks left this month. Random selection wastes the quota on low-value pages.')]));
children.push(paraMixed([bold('Fix: '), txt('Prioritization pulls from Opportunity Store impact_score ranking (E3) — checks run on pages tied to the highest-value opportunities first, not audit order.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED via E3.')]));

children.push(h3('Issue 2 — Cannibalization false positive on legitimately similar pages'));
children.push(paraMixed([bold('Problem: '), txt('Product variant pages (e.g., "Acme Pro 5 Blue" vs "Acme Pro 5 Red") are supposed to be similar — flagging them as cannibalization is noise.')]));
children.push(paraMixed([bold('Fix: '), txt('"Dismiss" option (C4) lets user mark as intentional. Dismissed pairs are excluded from future detection for that specific pair via a dedup_key, matching the pattern from Cluster 4\'s Opportunity Store.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — dismiss + dedup pattern reused from Rec Core.')]));

children.push(h3('Issue 3 — Bulk scan hits a page requiring JS rendering with heavy client-side content'));
children.push(paraMixed([bold('Problem: '), txt('Some pages render most content via JavaScript after initial load. A naive fetch would miss most of the content, producing false low scores.')]));
children.push(paraMixed([bold('Fix: '), txt('Already handled — Playwright renders full JS before extracting HTML (existing crawler behavior from dashboard\'s existing site crawl, reused here).')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — inherited from existing crawler.')]));

children.push(h3('Issue 4 — llms.txt goes stale if customer doesn\'t re-upload after changes'));
children.push(paraMixed([bold('Problem: '), txt('We regenerate the file on each audit run, but the customer must manually re-upload it to their server. If they forget, it goes stale.')]));
children.push(paraMixed([bold('Fix: '), txt('Show "Last uploaded: never" / timestamp indicator in Site Health tab. Nudge via Weekly Insights Digest (from feature suggestions) if llms.txt is >30 days stale.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — staleness indicator.')]));

children.push(h3('Issue 5 — Entity Check quota resets — same cadence as scorecard weekly limit?'));
children.push(paraMixed([bold('Problem: '), txt('Scorecard opens reset weekly (Monday UTC, per Cluster 4). Entity Check is described as monthly. Different cadence could confuse users.')]));
children.push(paraMixed([bold('Fix: '), txt('Keep Entity Check on MONTHLY reset (1st of month, UTC) — deliberately different from scorecard\'s weekly cadence because audits are run less frequently than opportunities are reviewed. Document clearly in UI.')]));
children.push(paraMixed([bold('Status: '), txt('RESOLVED — monthly cadence confirmed, distinct from scorecard weekly.')]));

children.push(h3('Issue 6 — Embedding cost scales with brand count at Studio/Agency'));
children.push(paraMixed([bold('Problem: '), txt('Studio/Agency have multiple brands; cannibalization detection runs per-brand. Cost could add up.')]));
children.push(paraMixed([bold('Fix: '), txt('At ~$0.003/brand for embeddings (100 pages), even 10 brands (Agency) = ~$0.03/month total. Negligible — no fix needed, just confirming it\'s a non-issue.')]));
children.push(paraMixed([bold('Status: '), txt('CONFIRMED — cost negligible at scale.')]));

children.push(pagebreak());

// 10. Edge Case Matrix
children.push(h1('10. Edge Case Matrix'));
children.push(small('Consolidated reference for engineering.'));

children.push(makeTable([
  ['Scenario', 'Handling'],
  ['Page returns 404 during bulk scan', 'Score all dimensions 0, flag as broken link in Issues'],
  ['Page blocked by robots.txt', 'Crawlability = 0, skip remaining dimensions, note reason'],
  ['Page has no schema at all', 'Schema = 0, specific fix suggested ("Add FAQPage schema")'],
  ['Entity Check requested on a page with <50 words', 'Skip — too little content to evaluate meaningfully'],
  ['Two pages have 100% identical content (duplicate)', 'Flag as cannibalization with highest-severity tag'],
  ['Customer has 0 pages in sitemap', 'Prompt to manually add URLs during onboarding'],
  ['Bulk scan limit exceeded (more URLs than tier allows)', 'Prioritize sitemap + cited URLs first, cut off at limit, show "X pages not scanned — upgrade for more"'],
  ['Entity Check cap fully exhausted', 'Show "0 checks remaining this month" — bulk scan still works, resets 1st of month'],
  ['Cannibalization pair — one page later deleted', 'Auto-resolve the opportunity, no orphaned reference'],
  ['llms.txt generation runs but 0 pages qualify (all low authority)', 'Generate file with best-available pages anyway, flag low confidence'],
], [3500, 5860]));

children.push(pagebreak());

// 11. Engineering Implementation
children.push(h1('11. Engineering Implementation'));

children.push(h2('11.1 Bulk Scan (per URL)'));
children.push(...code(
  'def bulk_scan_page(account_id, brand_id, url):\n' +
  '    html = crawl_with_playwright(url)  # reuses existing crawler\n' +
  '    if not html:\n' +
  '        return save_score(account_id, brand_id, url, all_zero=True, reason="crawl_failed")\n' +
  '\n' +
  '    crawlability = check_crawlability(url, html)   # robots.txt + status code\n' +
  '    schema = check_schema(html)                     # JSON-LD parsing\n' +
  '    structure = check_structure(html)                # heading hierarchy\n' +
  '    authority = check_authority(html)                 # word count, refs, date\n' +
  '    freshness = check_freshness(html)                  # last-modified\n' +
  '\n' +
  '    bulk_score = (\n' +
  '        crawlability * 0.20 + schema * 0.20 + structure * 0.20 +\n' +
  '        authority * 0.15 + freshness * 0.10\n' +
  '        # Note: weights sum to 0.85 — remaining 0.15 reserved for entity\n' +
  '    ) / 0.85 * 100  # normalize to 0-100 scale without entity\n' +
  '\n' +
  '    return save_score(account_id, brand_id, url, bulk_score,\n' +
  '                       crawlability, schema, structure, authority, freshness)'
));

children.push(h2('11.2 Entity Check Prioritization'));
children.push(...code(
  'def get_entity_check_queue(account_id, brand_id, max_checks):\n' +
  '    """Returns URLs to entity-check, prioritized by Opportunity Store impact."""\n' +
  '    prioritized = db.query("""\n' +
  '        SELECT DISTINCT o.affected_url\n' +
  '        FROM opportunities o\n' +
  '        WHERE o.account_id = %s AND o.brand_id = %s\n' +
  '          AND o.status IN (\'detected\', \'viewed\')\n' +
  '          AND o.affected_url IS NOT NULL\n' +
  '        ORDER BY o.impact_score DESC\n' +
  '        LIMIT %s\n' +
  '    """, account_id, brand_id, max_checks)\n' +
  '\n' +
  '    remaining = max_checks - len(prioritized)\n' +
  '    if remaining > 0:\n' +
  '        # Fill remaining slots with lowest bulk-scoring pages\n' +
  '        fallback = db.query("""\n' +
  '            SELECT url FROM geo_audits\n' +
  '            WHERE account_id = %s AND brand_id = %s\n' +
  '              AND url NOT IN %s\n' +
  '            ORDER BY bulk_score ASC LIMIT %s\n' +
  '        """, account_id, brand_id, prioritized, remaining)\n' +
  '        prioritized += fallback\n' +
  '\n' +
  '    return prioritized\n' +
  '\n' +
  '\n' +
  'def check_monthly_entity_quota(account_id):\n' +
  '    month_start = get_current_month_start_utc()\n' +
  '    used = db.query("""\n' +
  '        SELECT COUNT(*) FROM entity_checks\n' +
  '        WHERE account_id = %s AND checked_at >= %s\n' +
  '    """, account_id, month_start).scalar()\n' +
  '    limit = get_tier_entity_limit(account_id)\n' +
  '    return max(0, limit - used)'
));

children.push(h2('11.3 Cannibalization Detection'));
children.push(...code(
  'def detect_cannibalization(account_id, brand_id):\n' +
  '    pages = db.get_pages_with_content(account_id, brand_id, min_words=300)\n' +
  '\n' +
  '    # Trigger A: citation overlap\n' +
  '    citation_overlaps = db.query("""\n' +
  '        SELECT prompt_id, ARRAY_AGG(DISTINCT cited_url) as urls\n' +
  '        FROM citations\n' +
  '        WHERE account_id = %s AND brand_id = %s\n' +
  '          AND cited_url = ANY(%s)  -- only own URLs\n' +
  '        GROUP BY prompt_id\n' +
  '        HAVING COUNT(DISTINCT cited_url) > 1\n' +
  '    """, account_id, brand_id, [p.url for p in pages])\n' +
  '\n' +
  '    # Trigger B: content embedding similarity\n' +
  '    embeddings = {p.url: get_embedding(p.content) for p in pages}\n' +
  '    content_overlaps = []\n' +
  '    for url_a, url_b in itertools.combinations(embeddings.keys(), 2):\n' +
  '        similarity = cosine_similarity(embeddings[url_a], embeddings[url_b])\n' +
  '        if similarity >= 0.85:\n' +
  '            content_overlaps.append((url_a, url_b, similarity))\n' +
  '\n' +
  '    # Merge both trigger types into opportunities\n' +
  '    for overlap in citation_overlaps + content_overlaps:\n' +
  '        create_cannibalization_opportunity(account_id, brand_id, overlap)'
));

// 12. Not in V1 (Parked)
children.push(h1('12. Not in V1 (Parked)'));
children.push(makeTable([
  ['Item', 'Reason for deferral'],
  ['Automatic weekly/daily audit scheduling', 'On-demand only for V1 — reduces cost predictability risk'],
  ['Entity Check on ALL pages (uncapped)', 'Cost control — capped + prioritized instead'],
  ['AI-polished llms.txt descriptions (LLM-written, not templated)', 'Templated version is free and sufficient for V1'],
  ['Automatic 301 redirect execution (Consolidate option)', 'V1 shows recommendation only; customer implements manually'],
  ['Cross-brand cannibalization detection (Agency)', 'Per-brand only in V1, matches Cluster 4\'s "separate per brand" decision'],
  ['Historical audit score trending (score over time)', 'V1 shows latest snapshot only'],
  ['Automated llms.txt upload to customer server', 'Customer manually uploads in V1; auto-deploy is V1.5+'],
  ['Entity Check quota rollover (unused checks carry to next month)', 'V1 = use-it-or-lose-it monthly reset'],
], [4500, 4860]));

// ═══ CHANGES AFTER FINAL REVIEW ═══
children.push(pagebreak());
children.push(h1('13. Changes After Final Review (2026-07-08)'));
children.push(small('Applied after the 3-agent Opus final review + founder decisions. These SUPERSEDE earlier sections where they conflict. Global changes live in DECISION_LOG.md.'));

children.push(h2('13.1 Onboarding auto-runs the first GEO Audit (FIX — dead-rec risk)'));
children.push(paraMixed([bold('Problem found: '), txt('Schema-fix and On-page-rewrite rec types (RecTypes doc) trigger OFF GEO Audit results. But this doc locks audits as on-demand only. So those two rec types would be silently EMPTY until the customer manually runs an audit — a dead feature at launch.')]));
children.push(paraMixed([bold('Fix: '), txt('Onboarding automatically runs the first full GEO Audit (bulk scan) after the customer adds their site. This seeds Schema-fix + On-page-rewrite recs from day one. Subsequent audits remain on-demand.')]));

children.push(h2('13.2 Crawling: self-host, do not buy a scraping service for site pages'));
children.push(makeTable([
  ['Crawl target', 'Method', 'Cost'],
  ['Customer + competitor site pages (GEO Audit)', 'Self-hosted Playwright on a $40-60/mo server', 'Near-free per page (fixed monthly)'],
  ['Copilot AI answers (bot-protected)', 'Paid scraping service (Bright Data pay-as-you-go ~$0.75/1k) — V1.5 ONLY', 'Deferred with Copilot to V1.5'],
], [3200, 3600, 2560]));
children.push(paraMixed([bold('Key point: '), txt('Site pages are simple HTML — a paid scraping service at their JS-render tier would cost ~$8-19/brand/month and blow margins. Self-host these. Reserve paid scraping only for the genuinely hard target (Copilot), which is V1.5 anyway.')]));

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
