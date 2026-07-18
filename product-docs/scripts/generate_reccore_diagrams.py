"""Generate diagrams for Recommendation Engine Core deep-dive."""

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


# Diagram 1: Gap Detection Pipeline
def diagram_pipeline():
    fig, ax = plt.subplots(figsize=(11, 9), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 80)
    ax.axis('off')

    ax.text(50, 76, "Gap Detector Pipeline",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 72.5, "5 detector types run daily against sample data — pure SQL, zero LLM cost",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Input sources
    make_box(ax, 22, 60, 56, 8, "Stored Samples + Existing Dashboard Data",
             sub="visibility  •  citations  •  llm_matrix  •  topics  •  W/W deltas",
             fontsize=11, fill=LIGHT_BG)

    # 5 detectors
    detectors = [
        (2, "Citation Gap", "Competitor cited,\nyou aren't"),
        (21, "LLM-Matrix Gap", "Weak on\nspecific LLM"),
        (40, "Topic Gap", "Topic score\nbelow threshold"),
        (59, "Freshness/Decay", "W/W drop\n≥5%"),
        (78, "Cannibalization", "2 pages compete\nsame query"),
    ]

    for x, label, sub in detectors:
        make_arrow(ax, x + 9, 59.5, x + 9, 50, lw=1.2)
        make_box(ax, x, 40, 18, 10, label, sub=sub, fontsize=10)

    # Arrow to Opportunity Store
    for x, _, _ in detectors:
        make_arrow(ax, x + 9, 39.5, 50, 30, lw=1.0)

    make_box(ax, 22, 22, 56, 8, "Opportunity Store",
             sub="Deduplicate  •  Score  •  Rank  •  Tag",
             fontsize=11, fill=LIGHT_BG)

    # Arrow to scorecards
    make_arrow(ax, 50, 21.5, 50, 14)

    # Output
    make_box(ax, 22, 4, 56, 10, "Scorecards on Dashboard",
             sub="Rate-limited by tier  •  Ranked by impact × confidence\nUser clicks \"Fixed\" or auto-archives after 30 days",
             fontsize=11)

    plt.savefig(f"{ASSETS}/reccore_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: reccore_pipeline.png")


# Diagram 2: Scorecard Lifecycle State Machine
def diagram_lifecycle():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "Scorecard Lifecycle — State Machine",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "Explicit user action or auto-archive after 30 days",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # States
    make_box(ax, 5, 30, 18, 9, "DETECTED", sub="Gap found\nby detector", fontsize=10)
    make_box(ax, 30, 30, 18, 9, "VIEWED", sub="User opens\nscorecard", fontsize=10)
    make_box(ax, 55, 30, 18, 9, "FIXED", sub="User clicks\n\"Fixed\" button", fontsize=10, fill=LIGHT_BG)
    make_box(ax, 80, 30, 17, 9, "ARCHIVED", sub="30 days\nno action", fontsize=10, fill=LIGHT_BG)

    # Arrows
    make_arrow(ax, 23.5, 34.5, 30, 34.5, lw=1.4)
    make_arrow(ax, 48.5, 34.5, 55, 34.5, lw=1.4, label="click Fixed")

    # Auto-archive path
    make_arrow(ax, 23.5, 32, 80, 32, lw=1.2, label="30 days idle")

    # Regression path
    ax.text(78, 25, "Same gap detected later?", ha='center', fontsize=9, color=CAPTION, fontweight='bold')
    make_arrow(ax, 65, 30, 55, 15, lw=1.2)
    make_box(ax, 40, 6, 20, 9, "NEW SCORECARD", sub="Tagged: Previously fixed", fontsize=10)

    # Notes at bottom
    ax.text(50, 1,
            "\"Fixed\" click does NOT count against weekly limit. Auto-archived scorecards can reappear if gap re-detected.",
            ha='center', fontsize=9, color=TEXT, fontweight='bold')

    plt.savefig(f"{ASSETS}/reccore_lifecycle.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: reccore_lifecycle.png")


# Diagram 3: Scorecard UI Layout
def diagram_ui():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "Scorecard UI — Grid Layout",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "Pro tier example: 10 opens/week counter shown top-right",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Header bar
    ax.add_patch(Rectangle((5, 40), 90, 5, facecolor='#f7f7f7', edgecolor='#000000', linewidth=1))
    ax.text(8, 42.5, "Opportunities · 12 detected · 3 fixed", fontsize=10, fontweight='bold', color=TEXT)
    ax.text(92, 42.5, "5 / 10 opens this week", ha='right', fontsize=10, fontweight='bold', color=TEXT)

    # 6 scorecards in a grid (3 columns × 2 rows)
    cards = [
        ("Content gap · ChatGPT · High", "runnersworld.com cited\nAcme is not", 82),
        ("LLM-Matrix gap · Copilot · High", "Weak on Copilot only\n(48 vs 78 elsewhere)", 76),
        ("Topic gap · Accessories · Med", "58 vs your avg 72\n6 prompts affected", 65),
        ("Freshness/decay · High", "Trail-shoe guide\nlost 12% W/W", 58),
        ("Citation gap · Perplexity · Med", "wirecutter.com cited\nAcme not", 52),
        ("Cannibalization · Low", "2 pages compete\nfor best-trail", 41),
    ]

    x_starts = [7, 39, 71]
    y_starts = [24, 8]
    card_w = 25
    card_h = 13

    idx = 0
    for y in y_starts:
        for x in x_starts:
            if idx >= len(cards):
                break
            title, sub, impact = cards[idx]
            # Card
            rect = FancyBboxPatch((x, y), card_w, card_h,
                                   boxstyle="round,pad=0.08,rounding_size=0.4",
                                   linewidth=1.3, edgecolor="#000000", facecolor="#ffffff")
            ax.add_patch(rect)
            ax.text(x + 1, y + card_h - 1.5, title, fontsize=8.5, fontweight='bold', color=TEXT)
            ax.text(x + 1, y + card_h - 5, sub, fontsize=7.5, color=MUTED, verticalalignment='top')
            # Impact score bar
            ax.add_patch(Rectangle((x + 1, y + 1.5), card_w - 2, 1.5,
                                    facecolor='#e0e0e0', edgecolor='none'))
            ax.add_patch(Rectangle((x + 1, y + 1.5), (card_w - 2) * (impact/100), 1.5,
                                    facecolor='#333333', edgecolor='none'))
            ax.text(x + card_w - 1, y + 2.5, f"Impact {impact}",
                    ha='right', fontsize=7, color=TEXT, fontweight='bold')
            idx += 1

    # Footer note
    ax.text(50, 3.5,
            "Text heading identifies gap type. Impact bar visible. Click card to view brief + \"Fixed\" button.",
            ha='center', fontsize=9, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.4', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1))

    plt.savefig(f"{ASSETS}/reccore_ui.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: reccore_ui.png")


if __name__ == "__main__":
    diagram_pipeline()
    diagram_lifecycle()
    diagram_ui()
    print("\nAll diagrams generated.")
