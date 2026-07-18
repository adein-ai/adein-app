"""ClerAEO — Feature Plan PDF generator.

Converts a markdown plan file into a clean PDF in docs/Feature Plans/.

Usage:
    python3 scripts/generate_feature_plan_pdf.py <plan.md> "<Plan Title>" [output-basename]
"""

import re
import sys
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

OUT_DIR = Path(__file__).resolve().parent.parent / "docs" / "Feature Plans"

BLACK = colors.HexColor("#000000")
TEXT = colors.HexColor("#1a1a1a")
MUTED = colors.HexColor("#666666")
LINE = colors.HexColor("#cccccc")
LIGHT_BG = colors.HexColor("#f5f5f5")

styles = getSampleStyleSheet()
title_style = ParagraphStyle(
    "PlanTitle", parent=styles["Title"], fontName="Helvetica-Bold",
    fontSize=19, leading=23, textColor=BLACK, spaceAfter=4, alignment=TA_LEFT)
subtitle_style = ParagraphStyle(
    "PlanSubtitle", parent=styles["Normal"], fontName="Helvetica",
    fontSize=9.5, leading=13, textColor=MUTED, spaceAfter=16)
h1 = ParagraphStyle(
    "PlanH1", parent=styles["Heading1"], fontName="Helvetica-Bold",
    fontSize=14, leading=18, textColor=BLACK, spaceBefore=16, spaceAfter=7)
h2 = ParagraphStyle(
    "PlanH2", parent=styles["Heading2"], fontName="Helvetica-Bold",
    fontSize=11.5, leading=15, textColor=BLACK, spaceBefore=12, spaceAfter=5)
body = ParagraphStyle(
    "PlanBody", parent=styles["Normal"], fontName="Helvetica",
    fontSize=9.5, leading=14, textColor=TEXT, spaceAfter=5)
bullet = ParagraphStyle(
    "PlanBullet", parent=body, leftIndent=14, bulletIndent=4, spaceAfter=3)
code_style = ParagraphStyle(
    "PlanCode", parent=body, fontName="Courier", fontSize=8.5, leading=12,
    backColor=LIGHT_BG, borderPadding=6, leftIndent=6, rightIndent=6,
    spaceBefore=4, spaceAfter=8)


def inline_md(text: str) -> str:
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)
    text = re.sub(r"`([^`]+)`", r'<font face="Courier" size="8.5">\1</font>', text)
    text = re.sub(r"❌\s*", "✗ ", text)
    return text


def md_to_flowables(md: str):
    flow = []
    lines = md.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith("```"):
            block = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                block.append(lines[i])
                i += 1
            i += 1
            escaped = "<br/>".join(
                l.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                 .replace(" ", "&nbsp;")
                for l in block
            )
            flow.append(Paragraph(escaped, code_style))
            continue

        if stripped.startswith("|") and i + 1 < len(lines) and set(lines[i + 1].strip()) <= set("|-: "):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                rows.append(cells)
                i += 1
            rows.pop(1)  # separator row
            data = [[Paragraph(inline_md(c), body) for c in r] for r in rows]
            table = Table(data, hAlign="LEFT")
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), LIGHT_BG),
                ("GRID", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]))
            flow.append(table)
            flow.append(Spacer(1, 8))
            continue

        if stripped.startswith("# "):
            pass  # document title handled separately
        elif stripped.startswith("## "):
            flow.append(Paragraph(inline_md(stripped[3:]), h1))
        elif stripped.startswith("### "):
            flow.append(Paragraph(inline_md(stripped[4:]), h2))
        elif re.match(r"^\d+\.\s", stripped):
            flow.append(Paragraph(inline_md(stripped), bullet, bulletText="•"))
        elif stripped.startswith("- "):
            flow.append(Paragraph(inline_md(stripped[2:]), bullet, bulletText="•"))
        elif stripped:
            flow.append(Paragraph(inline_md(stripped), body))
        i += 1
    return flow


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    title = sys.argv[2]
    basename = sys.argv[3] if len(sys.argv) > 3 else re.sub(r"[^A-Za-z0-9]+", "_", title).strip("_")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{basename}.pdf"

    md = src.read_text()
    doc = SimpleDocTemplate(
        str(out_path), pagesize=A4,
        leftMargin=1.8 * cm, rightMargin=1.8 * cm,
        topMargin=1.8 * cm, bottomMargin=1.8 * cm,
        title=title, author="ClerAEO Product")

    flow = [
        Paragraph(title, title_style),
        Paragraph("ClerAEO · Feature Plan", subtitle_style),
    ]
    flow.extend(md_to_flowables(md))
    doc.build(flow)
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
