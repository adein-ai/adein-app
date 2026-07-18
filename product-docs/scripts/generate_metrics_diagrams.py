"""Generate diagrams for Mention Count + Position + W/W Change deep-dive."""

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle
import numpy as np

ASSETS = "/Users/tejsuniverse/Claude Code/ClerAEO/assets"

BG = "#ffffff"
TEXT = "#000000"
MUTED = "#2a2a2a"        # much darker than before for readability
CAPTION = "#333333"       # for subtitles/notes
LINE = "#000000"
LIGHT_BG = "#f0f0f0"      # slightly darker background for contrast


def make_box(ax, x, y, w, h, label, sub=None, fontsize=10, fill="#ffffff"):
    rect = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.08,rounding_size=0.4",
                          linewidth=1.4, edgecolor="#000000", facecolor=fill)
    ax.add_patch(rect)
    if sub:
        # Dynamic spacing based on number of subtitle lines
        n_sub_lines = sub.count('\n') + 1
        # Place label toward top, sub toward bottom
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
# Diagram 1: Metrics pipeline — 3 metrics from same sample data
# ─────────────────────────────────────────────────────────────────────────────
def diagram_pipeline():
    fig, ax = plt.subplots(figsize=(11, 9), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 96, "Three Metrics — Same Sample Data, Different Aggregations",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 92.5, "All derive from the stored samples table",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Source: samples table
    make_box(ax, 22, 77, 56, 9, "Stored Samples (last 7-14 days)",
             sub="brand_mentioned  •  position  •  sampled_at  •  llm  •  prompt_id",
             fontsize=11, fill=LIGHT_BG)

    # 3 branches down
    make_arrow(ax, 32, 76.5, 18, 65, lw=1.3)
    make_arrow(ax, 50, 76.5, 50, 65, lw=1.3)
    make_arrow(ax, 68, 76.5, 82, 65, lw=1.3)

    # Metric 1: Mention Count
    make_box(ax, 4, 54, 28, 11, "MENTION COUNT",
             sub="COUNT(samples WHERE\nbrand_mentioned = true)", fontsize=11)

    # Metric 2: Position Avg
    make_box(ax, 36, 54, 28, 11, "AVG POSITION",
             sub="MEAN(position values)\nfor mentions only", fontsize=11)

    # Metric 3: W/W Change
    make_box(ax, 68, 54, 28, 11, "W/W CHANGE",
             sub="Compare current 7d\nvs previous 7d", fontsize=11)

    # Arrows down to displays
    make_arrow(ax, 18, 53.5, 18, 44, lw=1.3)
    make_arrow(ax, 50, 53.5, 50, 44, lw=1.3)
    make_arrow(ax, 82, 53.5, 82, 44, lw=1.3)

    # Display outputs
    make_box(ax, 4, 34, 28, 9, "Display:  142",
             sub="Raw integer count", fontsize=11)
    make_box(ax, 36, 34, 28, 9, "Display:  2.1",
             sub="Decimal, 1 place", fontsize=11)
    make_box(ax, 68, 34, 28, 9, "Display:  +2.5%",
             sub="With arrow or em dash", fontsize=11)

    # Bottom: where each shows on dashboard
    make_arrow(ax, 50, 33.5, 50, 23, lw=1.3, label="all shown here")

    make_box(ax, 18, 12, 64, 10, "Industry Ranking Table",
             sub="Brand  •  Mentions  •  Position  •  Change  •  Visibility",
             fontsize=11, fill=LIGHT_BG)

    # Footer
    ax.text(50, 5, "All 3 metrics share underlying sample data. Changes to sampling affect all 3 equally.",
            ha='center', fontsize=9.5, color=TEXT, fontweight='bold')

    plt.savefig(f"{ASSETS}/metrics_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: metrics_pipeline.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 2: Position parsing decision tree
# ─────────────────────────────────────────────────────────────────────────────
def diagram_position_parsing():
    fig, ax = plt.subplots(figsize=(11, 8), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 70)
    ax.axis('off')

    ax.text(50, 66, "Position Parsing — Decision Tree",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 62.5, "How to assign a position when brand is mentioned in an LLM response",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Root
    make_box(ax, 33, 51, 34, 8, "LLM response mentions brand",
             fontsize=11, fill=LIGHT_BG)

    # Branch 1: List format
    make_arrow(ax, 40, 50.5, 17, 41, label="List format", lw=1.3)
    make_box(ax, 4, 32, 26, 8, "LIST FORMAT",
             sub="\"1. Brooks  2. Acme  3. Hoka\"", fontsize=10)
    make_arrow(ax, 17, 31.5, 17, 24, lw=1.3)
    make_box(ax, 4, 15, 26, 8, "Use list position",
             sub="Brooks=1, Acme=2, Hoka=3", fontsize=10)

    # Branch 2: Essay format
    make_arrow(ax, 50, 50.5, 50, 41, label="Essay format", lw=1.3)
    make_box(ax, 37, 32, 26, 8, "ESSAY FORMAT",
             sub="\"Brooks is great,\nAcme is also strong\"", fontsize=10)
    make_arrow(ax, 50, 31.5, 50, 24, lw=1.3)
    make_box(ax, 37, 15, 26, 8, "Use mention order",
             sub="Order of first mention", fontsize=10)

    # Branch 3: All equal
    make_arrow(ax, 60, 50.5, 83, 41, label="Tied", lw=1.3)
    make_box(ax, 70, 32, 26, 8, "TIE FORMAT",
             sub="\"You can try X, Y, or Z\"", fontsize=10)
    make_arrow(ax, 83, 31.5, 83, 24, lw=1.3)
    make_box(ax, 70, 15, 26, 8, "Use avg position",
             sub="All get average rank", fontsize=10)

    # Bottom rule
    ax.text(50, 8, "Rule: If brand appears MULTIPLE times in same response → use BEST (lowest) position",
            ha='center', fontsize=10, fontweight='bold', color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))
    ax.text(50, 3, "V1.5: LLM-assisted classification for truly ambiguous cases",
            ha='center', fontsize=9, color=CAPTION, fontweight='bold')

    plt.savefig(f"{ASSETS}/metrics_position_parsing.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: metrics_position_parsing.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 3: W/W change timeline (14-day requirement)
# ─────────────────────────────────────────────────────────────────────────────
def diagram_ww_timeline():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "W/W Change — When Can We Compute It?",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "Requires 14 days of history: 7 days current + 7 days previous",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Timeline
    days = list(range(15))
    day_positions = [5 + i * 6.2 for i in days]

    # Draw day markers
    for d, x in zip(days, day_positions):
        ax.plot([x, x], [30, 32], color='#000000', linewidth=1.3)
        ax.text(x, 28, f"D{d}", ha='center', fontsize=9, color=TEXT, fontweight='bold')

    # Baseline line
    ax.plot([day_positions[0], day_positions[-1]], [31, 31], color='#000000', linewidth=1.8)

    # State phases
    # Phase 1: < 3 days
    rect1 = Rectangle((day_positions[0], 35), day_positions[3] - day_positions[0], 4,
                      facecolor='#e5e5e5', edgecolor='#000000', linewidth=1.2)
    ax.add_patch(rect1)
    ax.text((day_positions[0] + day_positions[3])/2, 37, "Collecting baseline",
            ha='center', va='center', fontsize=9, fontweight='bold', color=TEXT)

    # Phase 2: 3-13 days
    rect2 = Rectangle((day_positions[3], 35), day_positions[13] - day_positions[3], 4,
                      facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2, linestyle='--')
    ax.add_patch(rect2)
    ax.text((day_positions[3] + day_positions[13])/2, 37, "Score shown, W/W = \"—\"",
            ha='center', va='center', fontsize=9, fontweight='bold', color=TEXT)

    # Phase 3: 14+ days
    rect3 = Rectangle((day_positions[13], 35), day_positions[-1] - day_positions[13] + 3, 4,
                      facecolor='#ffffff', edgecolor='#000000', linewidth=1.6)
    ax.add_patch(rect3)
    ax.text((day_positions[13] + day_positions[-1])/2 + 1.5, 37, "Full W/W",
            ha='center', va='center', fontsize=10, fontweight='bold', color=TEXT)

    # Windows for D14 comparison
    # Current window (Day 8-14)
    rect_c = Rectangle((day_positions[7], 11), day_positions[13] - day_positions[7] + 2, 4,
                       facecolor='#ffffff', edgecolor='#000000', linewidth=1.5)
    ax.add_patch(rect_c)
    ax.text((day_positions[7] + day_positions[13])/2, 8,
            "Current 7-day window (Days 8–14)", ha='center', fontsize=9, color=TEXT, fontweight='bold')

    # Previous window (Day 1-7)
    rect_p = Rectangle((day_positions[0], 19), day_positions[6] - day_positions[0] + 2, 4,
                       facecolor='#ffffff', edgecolor='#000000', linewidth=1.5, linestyle='--')
    ax.add_patch(rect_p)
    ax.text((day_positions[0] + day_positions[6])/2, 22,
            "Previous 7-day window (Days 1–7)", ha='center', fontsize=9, color=TEXT, fontweight='bold')

    # Arrow between them
    make_arrow(ax, day_positions[7], 22, day_positions[7], 15, label="compare", lw=1.4)

    # Bottom summary
    ax.text(50, 3.5,
            "Day 1: no W/W. Day 14: first real W/W. Before Day 14, Change column shows \"—\".",
            ha='center', fontsize=10, fontweight='bold', color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/metrics_ww_timeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: metrics_ww_timeline.png")


# ─── Generate all ──────────────────────────────────────────────────────────
if __name__ == "__main__":
    diagram_pipeline()
    diagram_position_parsing()
    diagram_ww_timeline()
    print("\nAll diagrams generated.")
