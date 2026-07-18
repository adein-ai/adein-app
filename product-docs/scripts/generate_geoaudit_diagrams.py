"""Generate diagrams for GEO Audit Engine + Cannibalization Detector deep-dive."""

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle

ASSETS = "/Users/tejsuniverse/Claude Code/ClerAEO/assets"

TEXT = "#000000"
MUTED = "#2a2a2a"
CAPTION = "#333333"
LINE = "#000000"
LIGHT_BG = "#f0f0f0"


def make_box(ax, x, y, w, h, label, sub=None, fontsize=10, fill="#ffffff"):
    rect = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.08,rounding_size=0.4",
                          linewidth=1.4, edgecolor="#000000", facecolor=fill)
    ax.add_patch(rect)
    if sub:
        n_sub_lines = sub.count('\n') + 1
        label_y = y + h - (1.8 if n_sub_lines > 1 else 1.5)
        sub_y = y + (2.0 if n_sub_lines > 1 else 1.5)
        ax.text(x + w/2, label_y, label, ha='center', va='center',
                fontsize=fontsize, fontweight='bold', color=TEXT)
        ax.text(x + w/2, sub_y, sub, ha='center', va='center',
                fontsize=fontsize - 1.5, color=MUTED)
    else:
        ax.text(x + w/2, y + h/2, label, ha='center', va='center',
                fontsize=fontsize, fontweight='bold', color=TEXT)


def make_arrow(ax, x1, y1, x2, y2, label=None, lw=1.4):
    ar = FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                          mutation_scale=15, linewidth=lw, color=LINE)
    ax.add_patch(ar)
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        ax.text(mx + 1.5, my, label, fontsize=9, color=CAPTION, fontweight='bold')


# Diagram 1: GEO Audit Pipeline (bulk scan -> entity check -> llms.txt)
def diagram_audit_pipeline():
    fig, ax = plt.subplots(figsize=(11, 10), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 90)
    ax.axis('off')

    ax.text(50, 87, "GEO Audit Engine — On-Demand Pipeline",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 83.5, "Bulk scan is free (rule-based). Entity check is capped, prioritized by impact.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Trigger
    make_box(ax, 30, 74, 40, 7, "User clicks \"Run Audit\"",
             sub="On-demand only — no auto-schedule", fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 73.5, 50, 66)

    # Bulk scan
    make_box(ax, 15, 55, 70, 10, "BULK SCAN (all URLs, up to tier limit)",
             sub="Crawlability + Schema + Structure + Authority + Freshness\n5 dimensions, rule-based, no LLM — cost ~$0.001/URL",
             fontsize=11)

    make_arrow(ax, 50, 54.5, 50, 47)

    # Site Health output
    make_box(ax, 15, 38, 32, 8, "Site Health Tab",
             sub="Score per page, all 5 dims", fontsize=10)
    make_box(ax, 53, 38, 32, 8, "llms.txt Generated",
             sub="Free — templated from\ncrawled metadata", fontsize=10)

    make_arrow(ax, 50, 37.5, 50, 30, label="pages ranked by Opportunity Store")

    # Entity check decision
    make_box(ax, 20, 20, 60, 8, "Prioritize by Impact",
             sub="Top pages from Opportunity Store get\nEntity Check first, up to tier's monthly cap",
             fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 19.5, 50, 12)

    # Entity check
    make_box(ax, 20, 3, 60, 8, "Entity Check (LLM, capped, on-demand)",
             sub="Haiku call — does page clearly name the brand/product?\nUpdates Issues tab with specific fix",
             fontsize=10)

    plt.savefig(f"{ASSETS}/geoaudit_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: geoaudit_pipeline.png")


# Diagram 2: Cannibalization Detection Flow
def diagram_cannibalization():
    fig, ax = plt.subplots(figsize=(11, 8), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 65)
    ax.axis('off')

    ax.text(50, 62, "Cannibalization Detector — Detection Flow",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 58.5, "Two independent triggers, either one fires the detector",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Two triggers
    make_box(ax, 5, 46, 42, 9, "Trigger A: Citation Overlap",
             sub="2+ of your pages cited for\nthe same tracked query", fontsize=10)
    make_box(ax, 53, 46, 42, 9, "Trigger B: Content Overlap",
             sub="Embedding similarity ≥ 0.85\nbetween 2 of your pages", fontsize=10)

    make_arrow(ax, 26, 45.5, 50, 36, lw=1.2)
    make_arrow(ax, 74, 45.5, 50, 36, lw=1.2)

    # Either fires
    make_box(ax, 25, 27, 50, 8, "Cannibalization Opportunity Created",
             sub="Minimum 300 words per page to qualify for check",
             fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 26.5, 50, 19)

    # Recommendation with 3 options
    make_box(ax, 10, 3, 80, 14, "Recommendation shown (all 3 options, user picks)",
             sub="1. Consolidate — 301 redirect weaker page to stronger\n" +
                 "2. Differentiate — rewrite one page to target a different angle\n" +
                 "3. Dismiss — user judges pages serve different purposes",
             fontsize=10)

    plt.savefig(f"{ASSETS}/geoaudit_cannibalization.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: geoaudit_cannibalization.png")


if __name__ == "__main__":
    diagram_audit_pipeline()
    diagram_cannibalization()
    print("\nAll diagrams generated.")
