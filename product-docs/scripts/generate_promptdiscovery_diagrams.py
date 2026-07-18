"""Generate diagrams for Prompt Discovery Engine + Competitor Prompt Mining deep-dive."""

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


# Diagram 1: Prompt Discovery Pipeline
def diagram_discovery():
    fig, ax = plt.subplots(figsize=(11, 12), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 105)
    ax.axis('off')

    ax.text(50, 102, "Prompt Discovery Pipeline — 5 Sources + Volume Anchor",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 98.5, "Sources run independently. Failures degrade gracefully. Composite scored 1-5.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Trigger
    make_box(ax, 25, 89, 50, 6, "Trigger: onboarding OR weekly Monday refresh",
             fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 88.5, 50, 83)

    # 5 sources in a row
    sources = [
        (3, "Google\nKeyword Planner", "Volume tier\n(ranged)\nAnchor 50%"),
        (23, "Google\nAutocomplete", "Presence signal\n15%"),
        (43, "Google\nTrends", "Direction\n15%"),
        (63, "Reddit\nAPI", "Discussion +\nsubreddit rec 10%"),
        (83, "LLM Haiku\nbrainstorm", "Semantic\nexpansion 10%"),
    ]

    for x, label, sub in sources:
        make_box(ax, x, 66, 14, 15, label, sub=sub, fontsize=9.5)

    # Arrows down to merge
    for x, _, _ in sources:
        make_arrow(ax, x + 7, 65.5, 50, 58, lw=1.0)

    # Merge + dedup
    make_box(ax, 20, 49, 60, 8, "Semantic Dedup (embeddings, ≥0.90 threshold)",
             sub="Reuses text-embedding-3-small from Cluster 5",
             fontsize=11, fill=LIGHT_BG)

    make_arrow(ax, 50, 48.5, 50, 42)

    # Score composite
    make_box(ax, 15, 32, 70, 9, "Weighted Composite Score (1-5)",
             sub="Volume tier (50%) + Autocomplete (15%) + Trends (15%) + Reddit (10%) + LLM (10%)\nVolume anchors the score. Other signals adjust, not replace.",
             fontsize=11)

    make_arrow(ax, 50, 31.5, 50, 25)

    # Surface
    make_box(ax, 15, 14, 70, 10, "Surface top N to UI (needs engineering decision)",
             sub="Ranked by composite. Reddit rec attached when subreddit relevance >= 0.6.\nDuplicates already-tracked hidden. Locale locked per account.",
             fontsize=11)

    make_arrow(ax, 50, 13.5, 50, 7)

    # User action
    make_box(ax, 25, 0, 50, 6, "User approves each candidate to add to tracking",
             fontsize=10, fill=LIGHT_BG)

    plt.savefig(f"{ASSETS}/promptdiscovery_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: promptdiscovery_pipeline.png")


# Diagram 2: Signal Composite Weighting
def diagram_signal_weights():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "Signal Composite — Volume Anchors, Others Adjust",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "Solves the validity problem: Reddit-only prompts can't inflate to 5/5",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Weights bar chart
    weights = [
        ("Google Volume", 50, "#000000"),
        ("Autocomplete", 15, "#333333"),
        ("Trends", 15, "#555555"),
        ("Reddit", 10, "#777777"),
        ("LLM brainstorm", 10, "#999999"),
    ]

    x_start = 10
    y_start = 24
    total_width = 80
    bar_h = 8

    x = x_start
    for label, weight, color in weights:
        w = total_width * weight / 100
        ax.add_patch(Rectangle((x, y_start), w, bar_h,
                                facecolor=color, edgecolor='white', linewidth=1))
        ax.text(x + w/2, y_start + bar_h + 1, f"{label}",
                ha='center', fontsize=9, fontweight='bold', color=TEXT)
        ax.text(x + w/2, y_start + bar_h/2, f"{weight}%",
                ha='center', va='center', fontsize=10, fontweight='bold',
                color='white' if weight >= 15 else 'black')
        x += w

    # Key insight
    ax.text(50, 15,
            "If Google volume returns 'no data' — prompt drops out (LLM hallucinations filtered)\n"
            "If Reddit fires but Google is low — score stays low (Reddit alone can't inflate)\n"
            "If Google is high AND Reddit fires — top-tier score (multi-signal validation)",
            ha='center', fontsize=10, color=TEXT,
            bbox=dict(boxstyle='round,pad=0.7', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/promptdiscovery_weights.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: promptdiscovery_weights.png")


if __name__ == "__main__":
    diagram_discovery()
    diagram_signal_weights()
    print("\nAll diagrams generated.")
