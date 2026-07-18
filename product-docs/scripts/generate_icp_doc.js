// ICP Research — D2C Category & Market Analysis
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
} = require('docx');
const fs = require('fs');

const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/ICP.docx';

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
function small(text) {
  return new Paragraph({
    spacing: { after: 100 },
    children: [new TextRun({ text, font: 'Arial', size: 17, color: '666666', italics: true })],
  });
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

const children = [];

children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'ICP Research — D2C Category & Market Analysis', font: 'Arial', size: 36, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 200 },
  children: [new TextRun({
    text: 'ClerAEO · Market Research · India, USA, UAE/Qatar · 2026-07-08',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));

// 1. Hypothesis
children.push(h1('1. Original Hypothesis'));
children.push(para(
  '"As a D2C brand grows, the agency serving it grows too. Wellness/Recovery and Skincare are the D2C ' +
  'categories that will boom over the next 3-5 years across India, Qatar, UAE, and USA — target the ' +
  'agencies serving these brands."'
));

// 2. Top 3 per region
children.push(h1('2. Top 3 Fastest-Growing D2C Categories Per Region (2026-2031)'));
children.push(makeTable([
  ['Rank', 'India', 'USA', 'UAE/Qatar'],
  ['1', 'Wellness/Nutrition — 39.7-52.7% CAGR', 'Wellness/Supplements (D2C channel) — 10-11.4% CAGR', 'Wellness/Supplements — 11.5% CAGR (proteins/aminos: 14.9%)'],
  ['2', 'Beauty/Skincare — 15.8-36.6% CAGR', 'Beauty/Skincare — 7.5-8.2% CAGR', 'Pet Food/Ingredients — 9.3% CAGR'],
  ['3', 'Personal Care (broader) — 24.9% CAGR', 'Social Commerce (channel) — 9.1% CAGR', 'Beauty/Skincare — 3.2-5.9% CAGR'],
], [900, 2820, 2820, 2820]));

children.push(h2('2.1 Combined Ranking — All Regions'));
children.push(makeTable([
  ['Overall Rank', 'Category', 'Region', 'CAGR'],
  ['1', 'Wellness/Nutrition', 'India', '39.7-52.7%'],
  ['2', 'Beauty/Skincare', 'India', '15.8-36.6%'],
  ['3', 'Personal Care', 'India', '24.9%'],
  ['4', 'Wellness/Supplements', 'UAE/Qatar', '11.5%'],
  ['5', 'Wellness/Supplements (D2C)', 'USA', '10-11.4%'],
  ['6', 'Pet Food/Ingredients', 'UAE/Qatar', '9.3%'],
  ['7', 'Beauty/Skincare', 'USA', '7.5-8.2%'],
  ['8', 'Beauty/Skincare', 'UAE/Qatar', '3.2-5.9%'],
], [1200, 3200, 2400, 2560]));

// 3. Verdict per region
children.push(h1('3. Hypothesis Verdict by Region'));
children.push(makeTable([
  ['Region', 'Verdict', 'Key evidence'],
  ['India', 'STRONGLY CONFIRMED — best market by far', 'Wellness #1 at 2-5x other regions\' growth. Funding up 125x YoY (2025). Skincare #2, also strong. Both outpace even the non-D2C version of the same category.'],
  ['USA', 'CONFIRMED, modest growth rates', 'Wellness D2C channel (10-11.4%) outpaces the product category itself (8.5%). Skincare solid (7.5-8.2%) but not a standout.'],
  ['UAE/Qatar', 'PARTIALLY CONFIRMED — wellness yes, skincare no', 'Wellness strong (11.5%, sub-segment 14.9%). Skincare surprisingly weak (3.2-5.9%) — "large and durable, not fast-growing." Pet care outgrows skincare here.'],
], [1800, 2800, 4760]));

// 4. Key findings
children.push(h1('4. Key Findings'));
children.push(makeTable([
  ['#', 'Finding'],
  ['1', 'Wellness is #1 in ALL three regions — the only category that holds true everywhere, not just a "common trend."'],
  ['2', 'India is not just "also good" — it is categorically different. Wellness there grows 3-5x faster than the same category in the US or Gulf.'],
  ['3', 'Skincare\'s rank changes by region: #2 in India and USA, but #3 in UAE/Qatar (beaten by pet food/ingredients).'],
  ['4', 'If picking ONE category + ONE region to go deep first: wellness in India, by a wide margin.'],
  ['5', 'Second-best bet for diversification: wellness in USA or UAE/Qatar (both cluster 10-11.5%) — not skincare outside India.'],
], [500, 8860]));

// 5. ICP — Agency angle
children.push(h1('5. Target ICP — Agency Angle'));
children.push(h2('5.1 Does agency growth track brand growth?'));
children.push(para(
  'Nuanced yes. Agency growth is NOT "one brand grows → its agency grows 1:1." It is "more brands in a ' +
  'growing category → more billable clients across many agencies." Reframe positioning from "your client ' +
  'is growing" to "how many brands are you managing visibility for."'
));

children.push(h2('5.2 Validated facts about the agency market'));
children.push(makeTable([
  ['Fact', 'Detail'],
  ['Category-specialized agencies exist and are rankable', 'HavStrategy, Sqroot, Intent Farm, Bigeye, Pennock — real, named, targetable wellness/skincare-focused agencies, not a hypothetical niche.'],
  ['Typical agency client load', '10-20 active brand accounts per agency — validates ClerAEO\'s Studio (5 brands) / Agency (10 brands) tier sizing.'],
  ['CMO AEO spending intent', '94% of CMOs plan to increase AEO spending this year (Conductor report).'],
  ['Agencies already sell AEO as a service', 'Packaged as a $1,000-$25,000/month retainer add-on. Agencies need tooling to deliver a service they are already selling — demand already exists.'],
  ['US market saturation', 'US AEO agency space already crowding ("every SEO agency slapping AEO on their page"). India and GCC are less saturated — genuine first-mover room.'],
], [3000, 6360]));

children.push(h2('5.3 Known research gap'));
children.push(para(
  'No hard data exists anywhere on "agency count growth" or "agency revenue CAGR" tied specifically to ' +
  'D2C wellness/skincare brands. Every research agent flagged this as inference from qualitative signals ' +
  '(agency positioning, pricing tier maturity), not a measured statistic. Would require primary research ' +
  '(LinkedIn headcount tracking, direct interviews) to close this gap.'
));

// 6. Recommendations
children.push(h1('6. Recommendations'));
children.push(makeTable([
  ['#', 'Recommendation'],
  ['1', 'Prioritize India first, not equally across all 4 markets. The wellness/nutrition growth rate there is a different category of opportunity than US/Gulf.'],
  ['2', 'Lead with wellness everywhere. Treat skincare as secondary specifically in the Gulf market — the data does not support it there the way it does in India/USA.'],
  ['3', 'Position sales pitch around "brands managed" not "brand growth rate." Agencies buy based on client count/need, not how fast any one client scales.'],
  ['4', 'Target wellness/skincare-specialized D2C agencies as the beachhead ICP — this is a real, defensible, rankable segment (confirmed via named agencies + listicles).'],
  ['5', 'Consider India + one secondary region (USA or UAE/Qatar, both ~10-11.5% wellness CAGR) rather than spreading across all three equally at launch.'],
], [500, 8860]));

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
