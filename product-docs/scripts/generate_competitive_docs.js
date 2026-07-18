// Competitive Intelligence — markdown -> DOCX converter for the Menttion teardown reports
require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');

const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, BorderStyle, WidthType, ShadingType,
} = require('docx');
const fs = require('fs');

const OUT_DIR = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Competitive Intelligence';
const SCRATCH = '/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad';

const FILES = [
  { md: 'menttion_report0_synthesis.md', out: '00_Synthesis_Rebuild_Plan.docx' },
  { md: 'menttion_report1_ui.md', out: '01_UI_and_Navigation_Map.docx' },
  { md: 'menttion_report2_workflows.md', out: '02_Features_and_Workflows.docx' },
  { md: 'menttion_report3_integrations_datamodel.md', out: '03_Integrations_and_Data_Model.docx' },
];

const CONTENT_WIDTH = 9360;
const border = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cellBorders = { top: border, bottom: border, left: border, right: border };
const headerBorder = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const headerCellBorders = { top: border, bottom: headerBorder, left: border, right: border };

function runsFromInline(text) {
  // handle **bold** and `code`
  const runs = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) runs.push(new TextRun({ text: text.slice(last, m.index), font: 'Arial', size: 20 }));
    const tok = m[0];
    if (tok.startsWith('**')) runs.push(new TextRun({ text: tok.slice(2, -2), font: 'Arial', size: 20, bold: true }));
    else runs.push(new TextRun({ text: tok.slice(1, -1), font: 'Courier New', size: 18 }));
    last = m.index + tok.length;
  }
  if (last < text.length) runs.push(new TextRun({ text: text.slice(last), font: 'Arial', size: 20 }));
  if (runs.length === 0) runs.push(new TextRun({ text: '', font: 'Arial', size: 20 }));
  return runs;
}

function cell(text, width, isHeader, firstCol) {
  return new TableCell({
    borders: isHeader ? headerCellBorders : cellBorders,
    width: { size: width, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({
      children: [new TextRun({ text: String(text).replace(/\*\*/g, ''), font: 'Arial', size: 15, bold: isHeader || firstCol })],
    })],
  });
}

function makeTable(rows) {
  const ncol = Math.max(...rows.map(r => r.length));
  const w = Math.floor(CONTENT_WIDTH / ncol);
  const widths = Array(ncol).fill(w);
  widths[ncol - 1] += CONTENT_WIDTH - w * ncol;
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map((r, i) => new TableRow({
      children: Array.from({ length: ncol }, (_, j) =>
        cell(r[j] || '', widths[j], i === 0, i > 0 && j === 0)),
    })),
  });
}

function convert(md) {
  const lines = md.split('\n');
  const children = [];
  let i = 0;
  let inCode = false, codeBuf = [];

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      if (!inCode) { inCode = true; codeBuf = []; }
      else {
        inCode = false;
        codeBuf.forEach(cl => children.push(new Paragraph({
          spacing: { after: 0 },
          shading: { fill: 'F4F4F4', type: ShadingType.CLEAR },
          children: [new TextRun({ text: cl || ' ', font: 'Courier New', size: 16 })],
        })));
        children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      }
      i++; continue;
    }
    if (inCode) { codeBuf.push(line); i++; continue; }

    // table block
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        if (/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) { i++; continue; }
        rows.push(lines[i].split('|').slice(1, -1).map(c => c.trim()));
        i++;
      }
      children.push(makeTable(rows));
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      continue;
    }

    const h1 = line.match(/^# (.+)/);
    const h2 = line.match(/^## (.+)/);
    const h3 = line.match(/^### (.+)/);
    const bullet = line.match(/^[-*] (.+)/);
    const num = line.match(/^(\d+)\. (.+)/);

    if (h1) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 160 },
        children: [new TextRun({ text: h1[1], font: 'Arial', size: 32, bold: true })] }));
    } else if (h2) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 },
        children: [new TextRun({ text: h2[1], font: 'Arial', size: 24, bold: true })] }));
    } else if (h3) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, spacing: { before: 200, after: 100 },
        children: [new TextRun({ text: h3[1], font: 'Arial', size: 21, bold: true })] }));
    } else if (bullet) {
      children.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: runsFromInline(bullet[1]) }));
    } else if (num) {
      children.push(new Paragraph({ spacing: { after: 60 },
        children: [new TextRun({ text: num[1] + '. ', font: 'Arial', size: 20, bold: true }), ...runsFromInline(num[2])] }));
    } else if (line.trim() === '') {
      // skip
    } else {
      children.push(new Paragraph({ spacing: { after: 100 }, children: runsFromInline(line) }));
    }
    i++;
  }
  return children;
}

(async () => {
for (const f of FILES) {
  const md = fs.readFileSync(`${SCRATCH}/${f.md}`, 'utf8');
  const children = convert(md);
  const doc = new Document({
    styles: {
      default: { document: { run: { font: 'Arial', size: 20 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 32, bold: true, font: 'Arial' }, paragraph: { spacing: { before: 240, after: 160 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 24, bold: true, font: 'Arial' }, paragraph: { spacing: { before: 280, after: 120 } } },
        { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 21, bold: true, font: 'Arial' }, paragraph: { spacing: { before: 200, after: 100 } } },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1080, bottom: 1440, left: 1080 } } },
      children,
    }],
  });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(`${OUT_DIR}/${f.out}`, buf);
  console.log(`Generated: ${f.out} (${children.length} blocks)`);
}
})();
