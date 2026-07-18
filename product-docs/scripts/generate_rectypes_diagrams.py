"""Generate diagrams for 12 Rec Types deep-dive."""

import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle

ASSETS = "/Users/tejsuniverse/Claude Code/ClerAEO/assets"

TEXT = "#000000"
MUTED = "#2a2a2a"
CAPTION = "#333333"
LINE = "#000000"
LIGHT_BG = "#f0f0f0"


def make_box(ax, x, y, w, h, label, sub=None, fontsize=10, fill="#ffffff", edge="#000000"):
    rect = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.08,rounding_size=0.4",
                          linewidth=1.4, edgecolor=edge, facecolor=fill)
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


# Diagram 1: 12 Rec Types Categorization
def diagram_categorization():
    fig, ax = plt.subplots(figsize=(11, 10), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 85)
    ax.axis('off')

    ax.text(50, 82, "12 Rec Types — V1 + V1.5 Split",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 78.5, "8 rec types V1 (already have detection infrastructure) + 4 V1.5",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # V1 section header
    ax.add_patch(Rectangle((2, 68), 96, 6, facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.4))
    ax.text(50, 71, "V1 — 8 REC TYPES (SHIPS FIRST)",
            ha='center', fontsize=11, fontweight='bold', color=TEXT)

    # V1 rec types in 2 rows of 4
    v1_recs = [
        (3, 55, "1. Content gap", "Missing content for cited query"),
        (27, 55, "2. On-page rewrite", "Existing page underperforms"),
        (51, 55, "3. Schema fix", "Missing structured data"),
        (75, 55, "4. Freshness/decay", "W/W visibility drop >=5%"),
        (3, 42, "5. Per-LLM specific", "Weak on one LLM"),
        (27, 42, "6. Prompt recommendation", "New candidate to track"),
        (51, 42, "7. Cannibalization fix", "Own pages competing"),
        (75, 42, "8. Competitor mining", "Competitor cited, you not"),
    ]

    for x, y, label, sub in v1_recs:
        make_box(ax, x, y, 22, 10, label, sub=sub, fontsize=9.5)

    # V1.5 section header
    ax.add_patch(Rectangle((2, 32), 96, 6, facecolor='#f0f0f0', edgecolor='#333333',
                            linewidth=1.4, linestyle='--'))
    ax.text(50, 35, "V1.5 — 4 REC TYPES (DEFERRED)",
            ha='center', fontsize=11, fontweight='bold', color=TEXT)

    # V1.5 rec types
    v15_recs = [
        (3, 19, "9. Reddit/Quora engage", "Full standalone rec type"),
        (27, 19, "10. Win-adjacent", "Similar prompt uncontested"),
        (51, 19, "11. Intent/funnel balance", "Imbalance in tracked set"),
        (75, 19, "12. Negative prompt", "Remove underperforming prompt"),
    ]

    for x, y, label, sub in v15_recs:
        make_box(ax, x, y, 22, 10, label, sub=sub, fontsize=9.5, edge="#666666")

    # Bottom note
    ax.text(50, 8,
            "All rec types share the same flow: Gap Detector → Opportunity Store → Scorecard → Brief Generator → Tasks → Attribution",
            ha='center', fontsize=9, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#ffffff', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/rectypes_categorization.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: rectypes_categorization.png")


# Diagram 2: Trigger Source Mapping
def diagram_trigger_sources():
    fig, ax = plt.subplots(figsize=(11, 10), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 90)
    ax.axis('off')

    ax.text(50, 87, "Rec Type Trigger Sources — Which Cluster Feeds Which",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 83.5, "Every rec type has a designated cluster that detects its trigger conditions",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Trigger sources (clusters) on left
    sources = [
        (2, 68, "Cluster 4\nGap Detector", "Citation gap\nLLM-matrix gap\nTopic gap\nFreshness/decay"),
        (2, 52, "Cluster 5\nGEO Audit", "Missing schema\nPoor structure\nCannibalization"),
        (2, 36, "Cluster 7\nPrompt Discovery", "New candidates\nCompetitor mined"),
        (2, 20, "Cluster 10 (V1.5)\nForum Monitor", "Reddit/Quora threads\nCompetitor mentions"),
        (2, 4, "V1.5 features\nnot yet in any cluster", "Intent classifier\nWin-adjacent\nNegative rec"),
    ]

    for x, y, label, sub in sources:
        make_box(ax, x, y, 24, 12, label, sub=sub, fontsize=9.5, fill=LIGHT_BG)

    # Rec types on right
    rec_types = [
        (54, 68, "1. Content gap"),
        (54, 60, "4. Freshness/decay"),
        (54, 52, "5. Per-LLM specific"),
        (54, 44, "2. On-page rewrite"),
        (54, 36, "3. Schema fix"),
        (54, 28, "7. Cannibalization fix"),
        (54, 20, "6. Prompt recommendation"),
        (54, 12, "8. Competitor mining"),
        (54, 4, "9. Reddit/Quora engage (V1.5)"),
        (79, 68, "10. Win-adjacent (V1.5)"),
        (79, 60, "11. Intent/funnel (V1.5)"),
        (79, 52, "12. Negative prompt (V1.5)"),
    ]

    for x, y, label in rec_types:
        make_box(ax, x, y, 20, 6, label, fontsize=9)

    plt.savefig(f"{ASSETS}/rectypes_triggers.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: rectypes_triggers.png")


if __name__ == "__main__":
    diagram_categorization()
    diagram_trigger_sources()
    print("\nAll diagrams generated.")
