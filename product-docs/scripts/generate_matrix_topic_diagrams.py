"""Generate diagrams for LLM Matrix + Topic Visibility deep-dive."""

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle
import numpy as np

ASSETS = "/Users/tejsuniverse/Claude Code/ClerAEO/assets"

BG = "#ffffff"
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


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 1: Filter pipeline
# ─────────────────────────────────────────────────────────────────────────────
def diagram_filter_pipeline():
    fig, ax = plt.subplots(figsize=(11, 8), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 65)
    ax.axis('off')

    ax.text(50, 62, "LLM Matrix + Topic Visibility — Same Formula, Different Filters",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 58.5, "Both use the composite visibility formula with different WHERE clauses",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Source
    make_box(ax, 30, 47, 40, 8, "Stored Samples",
             sub="brand_mentioned  •  position  •  llm  •  prompt_id  •  topic",
             fontsize=11, fill=LIGHT_BG)

    # Branches
    make_arrow(ax, 40, 46.5, 22, 35, lw=1.3)
    make_arrow(ax, 60, 46.5, 78, 35, lw=1.3)

    # LLM Matrix branch
    make_box(ax, 6, 24, 32, 10, "LLM MATRIX",
             sub="Filter: llm = ONE_LLM\n(e.g., 'chatgpt')", fontsize=11)

    # Topic branch
    make_box(ax, 62, 24, 32, 10, "TOPIC VISIBILITY",
             sub="Filter: prompt.topic = ONE_TOPIC\n(e.g., 'footwear')", fontsize=11)

    # Arrows down
    make_arrow(ax, 22, 23.5, 22, 15, lw=1.3)
    make_arrow(ax, 78, 23.5, 78, 15, lw=1.3)

    # Same formula
    make_box(ax, 6, 4, 88, 10, "SAME FORMULA",
             sub="visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)",
             fontsize=11, fill=LIGHT_BG)

    plt.savefig(f"{ASSETS}/matrix_topic_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: matrix_topic_pipeline.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 2: LLM Matrix layout mockup
# ─────────────────────────────────────────────────────────────────────────────
def diagram_matrix_layout():
    fig, ax = plt.subplots(figsize=(11, 6.5), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "LLM Matrix — Layout & Behavior",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "Rows = brands (sorted by overall visibility). Columns = 5 LLMs (fixed order).",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Grid
    brands = [
        ("RivalBrand", [81, 76, 68, 72, 73]),
        ("Acme Corp", [78, 65, 52, 71, 48]),
        ("Globex Inc", [62, 54, 49, 58, 66]),
        ("NorthPeak Co", [44, 28, 51, 42, 47]),
    ]
    llms = ["ChatGPT", "Perplexity", "Gemini", "Claude", "Copilot"]

    x_start = 22
    y_top = 40
    col_w = 12
    row_h = 6

    # Column headers
    for i, llm in enumerate(llms):
        ax.text(x_start + col_w/2 + i * col_w, y_top + 1.5, llm,
                ha='center', fontsize=9.5, fontweight='bold', color=TEXT)

    # Rows
    for r, (brand, scores) in enumerate(brands):
        y = y_top - (r + 1) * row_h
        # Brand label
        ax.text(x_start - 1, y + row_h/2, brand, ha='right', va='center',
                fontsize=9.5, fontweight='bold' if brand == "Acme Corp" else 'normal', color=TEXT)
        # Cells
        for i, score in enumerate(scores):
            x = x_start + i * col_w
            # Determine cell fill — subtle heat: darker for lower
            if score >= 70:
                fill = "#ffffff"
            elif score >= 50:
                fill = "#f5f5f5"
            else:
                fill = "#e0e0e0"
            # Highlight the weakest for Acme Corp (48 on Copilot)
            edge = "#000000"
            lw = 1.2
            if brand == "Acme Corp" and score == 48:
                edge = "#000000"
                lw = 2.5
            rect = Rectangle((x, y), col_w, row_h, facecolor=fill,
                              edgecolor=edge, linewidth=lw)
            ax.add_patch(rect)
            ax.text(x + col_w/2, y + row_h/2, str(score), ha='center', va='center',
                    fontsize=10, fontweight='bold', color=TEXT)

    # Callouts
    ax.annotate("← Bold border = biggest gap on your row",
                xy=(x_start + 4 * col_w + col_w/2, y_top - 2 * row_h + row_h/2),
                xytext=(90, 21),
                fontsize=9, color=TEXT, fontweight='bold',
                arrowprops=dict(arrowstyle='->', color='#333333', lw=1.2))

    ax.text(50, 3, "Empty cell = brand never appears on that LLM. Shows as \"—\" (not 0).",
            ha='center', fontsize=9.5, fontweight='bold', color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/matrix_layout.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: matrix_layout.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 3: Topic Visibility layout
# ─────────────────────────────────────────────────────────────────────────────
def diagram_topic_layout():
    fig, ax = plt.subplots(figsize=(11, 6), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 50)
    ax.axis('off')

    ax.text(50, 47, "Topic Visibility — Layout & Behavior",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 43.5, "Horizontal bar list. Sorted by score descending (best at top).",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    topics = [
        ("Footwear · Running shoes", 14, 82),
        ("Apparel · Performance wear", 9, 71),
        ("Accessories · Hydration", 6, 58),
        ("Untagged", 3, 45),
    ]

    y_top = 36
    row_h = 6.5
    x_start = 10
    label_w = 32
    bar_x = x_start + label_w + 2
    bar_w = 45

    for i, (name, count, score) in enumerate(topics):
        y = y_top - i * row_h

        # Label
        ax.text(x_start, y + row_h/2 + 0.6, name, ha='left', va='center',
                fontsize=10, fontweight='bold', color=TEXT)
        # Prompt count
        ax.text(x_start, y + row_h/2 - 1.3, f"{count} prompts",
                ha='left', va='center', fontsize=8.5, color=CAPTION)

        # Bar background
        ax.add_patch(Rectangle((bar_x, y + 1), bar_w, 3.5,
                                facecolor='#f0f0f0', edgecolor='#000000', linewidth=1))
        # Bar fill
        fill_w = bar_w * (score / 100)
        ax.add_patch(Rectangle((bar_x, y + 1), fill_w, 3.5,
                                facecolor='#333333', edgecolor='none'))

        # Score number
        ax.text(bar_x + bar_w + 2, y + row_h/2, str(score),
                ha='left', va='center', fontsize=11, fontweight='bold', color=TEXT)

    # Footer
    ax.text(50, 3,
            "Topics with < 3 prompts hidden. Untagged bucket shown at bottom in gray.",
            ha='center', fontsize=9.5, fontweight='bold', color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/topic_layout.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: topic_layout.png")


if __name__ == "__main__":
    diagram_filter_pipeline()
    diagram_matrix_layout()
    diagram_topic_layout()
    print("\nAll diagrams generated.")
