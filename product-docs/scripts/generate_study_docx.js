require('module').globalPaths.push('/Users/tejsuniverse/.nvm/versions/node/v24.14.1/lib/node_modules');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, BorderStyle, WidthType, ShadingType } = require('docx');
const fs = require('fs');
const SRC = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Competitive Intelligence/study/Competitive_Study_and_Recommendations.md';
const OUT = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/Competitive Intelligence/06_Competitive_Improvements.docx';
const CW = 9360;
const b = { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' };
const cb = { top: b, bottom: b, left: b, right: b };
const hb = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
const hcb = { top: b, bottom: hb, left: b, right: b };
function inl(text){const r=[];const rx=/(\*\*[^*]+\*\*|`[^`]+`)/g;let last=0,m;while((m=rx.exec(text))){if(m.index>last)r.push(new TextRun({text:text.slice(last,m.index),font:'Arial',size:19}));const t=m[0];if(t.startsWith('**'))r.push(new TextRun({text:t.slice(2,-2),font:'Arial',size:19,bold:true}));else r.push(new TextRun({text:t.slice(1,-1),font:'Courier New',size:17}));last=m.index+t.length;}if(last<text.length)r.push(new TextRun({text:text.slice(last),font:'Arial',size:19}));if(!r.length)r.push(new TextRun({text:'',font:'Arial',size:19}));return r;}
function cell(t,w,h,fc){return new TableCell({borders:h?hcb:cb,width:{size:w,type:WidthType.DXA},margins:{top:50,bottom:50,left:90,right:90},children:[new Paragraph({children:[new TextRun({text:String(t).replace(/\*\*/g,''),font:'Arial',size:14,bold:h||fc})]})]});}
function tbl(rows){const n=Math.max(...rows.map(r=>r.length));const w=Math.floor(CW/n);const ws=Array(n).fill(w);ws[n-1]+=CW-w*n;return new Table({width:{size:CW,type:WidthType.DXA},columnWidths:ws,rows:rows.map((r,i)=>new TableRow({children:Array.from({length:n},(_,j)=>cell(r[j]||'',ws[j],i===0,i>0&&j===0))}))});}
const lines=fs.readFileSync(SRC,'utf8').split('\n');const ch=[];let i=0;
while(i<lines.length){const l=lines[i];
if(l.trim().startsWith('|')&&i+1<lines.length&&/^\s*\|[\s:|-]+\|\s*$/.test(lines[i+1])){const rows=[];while(i<lines.length&&lines[i].trim().startsWith('|')){if(/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])){i++;continue;}rows.push(lines[i].split('|').slice(1,-1).map(c=>c.trim()));i++;}ch.push(tbl(rows));ch.push(new Paragraph({spacing:{after:120},children:[]}));continue;}
const h1=l.match(/^# (.+)/),h2=l.match(/^## (.+)/),h3=l.match(/^### (.+)/),bu=l.match(/^[-*] (.+)/);
if(h1)ch.push(new Paragraph({heading:HeadingLevel.HEADING_1,spacing:{before:240,after:140},children:[new TextRun({text:h1[1],font:'Arial',size:30,bold:true})]}));
else if(h2)ch.push(new Paragraph({heading:HeadingLevel.HEADING_2,spacing:{before:260,after:110},children:[new TextRun({text:h2[1],font:'Arial',size:23,bold:true})]}));
else if(h3)ch.push(new Paragraph({heading:HeadingLevel.HEADING_3,spacing:{before:180,after:90},children:[new TextRun({text:h3[1],font:'Arial',size:20,bold:true})]}));
else if(bu)ch.push(new Paragraph({bullet:{level:0},spacing:{after:50},children:inl(bu[1])}));
else if(l.trim()==='' ){}
else ch.push(new Paragraph({spacing:{after:90},children:inl(l)}));
i++;}
const doc=new Document({styles:{default:{document:{run:{font:'Arial',size:19}}},paragraphStyles:[{id:'Heading1',name:'Heading 1',basedOn:'Normal',next:'Normal',quickFormat:true,run:{size:30,bold:true,font:'Arial'},paragraph:{spacing:{before:240,after:140}}},{id:'Heading2',name:'Heading 2',basedOn:'Normal',next:'Normal',quickFormat:true,run:{size:23,bold:true,font:'Arial'},paragraph:{spacing:{before:260,after:110}}},{id:'Heading3',name:'Heading 3',basedOn:'Normal',next:'Normal',quickFormat:true,run:{size:20,bold:true,font:'Arial'},paragraph:{spacing:{before:180,after:90}}}]},sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1440,right:1080,bottom:1440,left:1080}}},children:ch}]});
Packer.toBuffer(doc).then(buf=>{fs.writeFileSync(OUT,buf);console.log('Generated:',OUT,'blocks:',ch.length);});
