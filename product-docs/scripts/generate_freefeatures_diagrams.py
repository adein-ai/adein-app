"""Generate diagrams for Free Features (AI Insights) deep-dive."""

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


# Diagram 1: AI Insights Tab Layout with 3 V1 features
def diagram_insights_tab():
    fig, ax = plt.subplots(figsize=(11, 9), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 75)
    ax.axis('off')

    ax.text(50, 72, "AI Insights Tab — V1 Layout",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 68, "3 free features that leverage existing data. Zero net-new LLM cost.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Tab header
    ax.add_patch(Rectangle((5, 58), 90, 6, facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.4))
    ax.text(50, 61, "AI INSIGHTS TAB",
            ha='center', fontsize=11, fontweight='bold', color=TEXT)

    # Feature 1: Competitor Weakness Radar
    make_box(ax, 5, 42, 28, 12, "Competitor Weakness Radar",
             sub="Which competitors are\nweakest on which LLMs\n\nData source:\nLLM Matrix (Cluster 3)",
             fontsize=10)

    # Feature 2: Prompt Performance Ranking
    make_box(ax, 36, 42, 28, 12, "Prompt Performance Ranking",
             sub="Ranked list of tracked\nprompts by visibility\n\nData source:\nSamples table (Cluster 1)",
             fontsize=10)

    # Feature 3: LLM Ranking Card
    make_box(ax, 67, 42, 28, 12, "LLM Ranking Card",
             sub="Which LLM you win most\nvs weakest\n\nData source:\nLLM Matrix (Cluster 3)",
             fontsize=10)

    # V1.5 preview section (dimmed)
    ax.add_patch(Rectangle((5, 28), 90, 6, facecolor='#f7f7f7', edgecolor='#666666',
                            linewidth=1.4, linestyle='--'))
    ax.text(50, 31, "COMING IN V1.5",
            ha='center', fontsize=10, fontweight='bold', color='#333333', style='italic')

    # V1.5 features
    make_box(ax, 5, 14, 28, 12, "AI Insights Digest",
             sub="Plain-English weekly recap\nof what changed\n\nDependency:\nNotifications infra",
             fontsize=10, edge="#666666")

    make_box(ax, 36, 14, 28, 12, "Category Baseline",
             sub="Cross-customer benchmark\nby vertical\n\nDependency:\n5+ customers per vertical",
             fontsize=10, edge="#666666")

    make_box(ax, 67, 14, 28, 12, "Attribution Streak",
             sub="Consecutive positive lift\ncounter with celebration\n\nDependency:\nMeasured tasks",
             fontsize=10, edge="#666666")

    # Bottom note
    ax.text(50, 4,
            "All 3 V1 features use progressive disclosure — unlock as data thresholds are met.",
            ha='center', fontsize=10, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/free_insights_tab.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: free_insights_tab.png")


if __name__ == "__main__":
    diagram_insights_tab()
    print("\nAll diagrams generated.")
