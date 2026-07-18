// ClerAEO — Master Feature Inventory for Keep/Remove Decision
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, BorderStyle, WidthType, ShadingType,
} = require('docx');
const fs = require('fs');

const SRC = '/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/cleraeo_master_inventory.md';
const OUTPUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Feature_Review_Master_List.docx';

const border = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const headerBorder = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const headerCellBorders = { top: border, bottom: headerBorder, left: border, right: border };
const CONTENT_WIDTH = 9360;

function txt(text, opts = {}) { return new TextRun({ text, font: 'Arial', size: 18, ...opts }); }
function para(text, opts = {}) {
  return new Paragraph({ spacing: { after: 80 }, children: [typeof text === 'string' ? txt(text) : text], ...opts });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 120 },
    children: [new TextRun({ text, font: 'Arial', size: 26, bold: true })],
  });
}
function small(text) {
  return new Paragraph({
    spacing: { after: 100 },
    children: [new TextRun({ text, font: 'Arial', size: 16, color: '666666', italics: true })],
  });
}
function statusColor(status) {
  if (/^V1$/.test(status)) return '000000';
  if (/^V1\.5/.test(status)) return '555555';
  if (/^Demoted/.test(status)) return '777777';
  return '999999'; // Parked
}
function cell(text, width, isHeader = false, opts = {}) {
  return new TableCell({
    borders: isHeader ? headerCellBorders : cellBorders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    shading: opts.shade ? { fill: opts.shade, type: ShadingType.CLEAR } : undefined,
    children: [new Paragraph({
      children: [new TextRun({ text: String(text), font: 'Arial', size: isHeader ? 16 : 15, bold: isHeader, color: opts.color || '000000' })],
    })],
  });
}
function makeTable(data, widths, colColors) {
  const rows = data.map((row, i) => new TableRow({
    children: row.map((c, j) => cell(c, widths[j], i === 0, i > 0 ? { color: colColors && colColors[j] ? colColors[j](row) : undefined } : {})),
  }));
  return new Table({ width: { size: CONTENT_WIDTH, type: WidthType.DXA }, columnWidths: widths, rows });
}

// ── Parse the markdown ──
const md = fs.readFileSync(SRC, 'utf8');
const lines = md.split('\n');

const clusters = []; // { title, note, rows: [[Feature,Desc,Status,Why,Cost]] }
let current = null;
let inTable = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const h2 = line.match(/^## (.+)/);
  if (h2) {
    current = { title: h2[1].trim(), note: '', rows: [] };
    clusters.push(current);
    inTable = false;
    continue;
  }
  const italic = line.match(/^\*(.+)\*$/);
  if (italic && current && current.rows.length === 0) {
    current.note = italic[1].replace(/\*/g, '');
    continue;
  }
  if (line.startsWith('|') && current) {
    if (line.includes('---')) { inTable = true; continue; }
    const cols = line.split('|').slice(1, -1).map(c => c.trim());
    if (cols[0] === 'Feature' || cols[0] === 'Item') continue; // header row
    if (cols.length >= 5) current.rows.push(cols);
  }
}

// ── Build document ──
const children = [];

children.push(new Paragraph({
  spacing: { after: 40 },
  children: [new TextRun({ text: 'Master Feature Inventory — V1 Keep/Remove Decision', font: 'Arial', size: 34, bold: true })],
}));
children.push(new Paragraph({
  spacing: { after: 160 },
  children: [new TextRun({
    text: 'ClerAEO · Consolidated from all 11 cluster deep-dives + DECISION_LOG.md · 2026-07-10',
    font: 'Arial', size: 18, color: '666666', italics: true,
  })],
}));
children.push(para('This is a pure inventory, not a new recommendation — every row below is pulled directly from the locked cluster docs and the final-review changes in DECISION_LOG.md. Nothing here has been added, cut, or reprioritized. Use the "Your Call" column to mark each row Keep / Remove / Defer as you go through it.'));
children.push(small('Status legend: V1 = shipping at launch · V1.5 = shipping shortly after launch · Demoted = renamed/scope-reduced after final review · Parked = deferred to V2+, not in near-term scope.'));

const colWidths = [1500, 3000, 1000, 2660, 700, 500];
// Feature | Description | Status | Why It Matters | Cost | Your Call

for (const c of clusters) {
  children.push(h1(c.title));
  if (c.note) children.push(small(c.note));
  const header = ['Feature', 'Description', 'Status', 'Why It Matters', 'Cost', 'Your Call'];
  const data = [header, ...c.rows.map(r => [r[0], r[1], r[2], r[3], r[4], ''])];
  children.push(makeTable(data, colWidths, {
    2: (row) => statusColor(row[2]),
  }));
  children.push(para(''));
}

const doc = new Document({
  styles: {
    default: { document: { run: { font: 'Arial', size: 18 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 26, bold: true, font: 'Arial', color: '000000' },
        paragraph: { spacing: { before: 320, after: 120 }, outlineLevel: 0 } },
    ],
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1440, right: 1080, bottom: 1440, left: 1080 },
      },
    },
    children,
  }],
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync(OUTPUT, buffer);
  console.log(`DOCX generated: ${OUTPUT}`);
  console.log(`Clusters: ${clusters.length}, total feature rows: ${clusters.reduce((a, c) => a + c.rows.length, 0)}`);
});
