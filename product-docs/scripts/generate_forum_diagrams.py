"""Generate diagrams for Forum Monitor deep-dive (V1.5)."""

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


def make_arrow(ax, x1, y1, x2, y2, label=None, lw=1.4):
    ar = FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                          mutation_scale=15, linewidth=lw, color=LINE)
    ax.add_patch(ar)
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        ax.text(mx + 1.5, my, label, fontsize=9, color=CAPTION, fontweight='bold')


# Diagram 1: Forum Monitor Weekly Pipeline
def diagram_pipeline():
    fig, ax = plt.subplots(figsize=(11, 12), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    ax.text(50, 97, "Forum Monitor Weekly Pipeline",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 93.5, "Two-pass filter minimizes API cost. Tier priority prevents scorecard flood.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Weekly trigger
    make_box(ax, 30, 84, 40, 6, "Weekly job triggers (Reddit + Quora)",
             fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 83.5, 50, 78)

    # Pass 1: Cheap fetch
    make_box(ax, 15, 68, 70, 9, "Pass 1: Fetch thread IDs + engagement counts",
             sub="Cheap API calls. Filter by ≥10 comments AND ≥25 upvotes AND ≤90 days OR evergreen criteria.",
             fontsize=11)

    make_arrow(ax, 50, 67.5, 50, 62)

    # Pass 2: Detailed fetch
    make_box(ax, 15, 52, 70, 9, "Pass 2: Fetch full details for filtered threads only",
             sub="~80% cost reduction vs fetch-all. Full comment content, timestamps, mod flags.",
             fontsize=11)

    make_arrow(ax, 50, 51.5, 50, 46)

    # Sentiment + safety filter
    make_box(ax, 15, 36, 70, 9, "Sentiment + Safety Filter (Haiku)",
             sub="Exclude negative-sentiment threads. Compute Risk Level for each thread.",
             fontsize=11, fill=LIGHT_BG)

    make_arrow(ax, 50, 35.5, 50, 30)

    # Tier detection
    make_box(ax, 5, 20, 44, 8, "Tier A Detection",
             sub="Thread mentions competitor by name\n(Priority: fills weekly quota first)", fontsize=10)
    make_box(ax, 51, 20, 44, 8, "Tier B Detection",
             sub="Topic-relevant, no specific competitor\n(Queued if Tier A fills quota)", fontsize=10)

    make_arrow(ax, 27, 19.5, 40, 12, lw=1.2)
    make_arrow(ax, 73, 19.5, 60, 12, lw=1.2)

    # Cross-customer cap
    make_box(ax, 20, 3, 60, 8, "Cross-Customer Cap + Rate Limiter",
             sub="Max 3 customers per thread per week. Global limiter enforced.",
             fontsize=10, fill=LIGHT_BG)

    plt.savefig(f"{ASSETS}/forum_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: forum_pipeline.png")


# Diagram 2: Two-Tier Detection with Examples
def diagram_tiers():
    fig, ax = plt.subplots(figsize=(11, 9), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 75)
    ax.axis('off')

    ax.text(50, 72, "Two-Tier Thread Detection",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 68, "Real Acme (shoe brand) scenarios — both tiers surface, Tier A prioritized",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Tier A header
    ax.add_patch(Rectangle((2, 58), 96, 6, facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.4))
    ax.text(50, 61, "TIER A — Competitor Mention (steal the citation opportunity)",
            ha='center', fontsize=11, fontweight='bold', color=TEXT)

    # Tier A examples
    tier_a_examples = [
        (3, "Thread 1", "r/trailrunning · 89 comments\n\"Brooks vs Hoka for trail running?\"\nBoth competitors mentioned; Acme absent"),
        (35, "Thread 2", "r/running · 156 comments\n\"Anyone here run in Brooks Cascadia?\"\nDirect competitor discussion"),
        (67, "Thread 3", "r/UltrarunningNutrition · 47 comments\n\"Best trail shoes 2026?\"\nCompetitors named in comments"),
    ]
    for x, label, sub in tier_a_examples:
        make_box(ax, x, 46, 30, 10, label, sub=sub, fontsize=9.5)

    # Tier B header
    ax.add_patch(Rectangle((2, 34), 96, 6, facecolor='#f0f0f0', edgecolor='#333333',
                            linewidth=1.4, linestyle='--'))
    ax.text(50, 37, "TIER B — Topic Relevance (own the topic opportunity)",
            ha='center', fontsize=11, fontweight='bold', color=TEXT)

    # Tier B examples
    tier_b_examples = [
        (3, "Thread 4", "r/AdvancedRunning · 34 comments\n\"Marathon training on trails\"\nTopic match; no brands named"),
        (35, "Thread 5", "r/trailrunning · 78 comments\n\"Why do trail shoes wear so fast?\"\nTopic match; footwear durability"),
        (67, "Thread 6", "r/running · 92 comments\n\"Flat feet + long-distance = help?\"\nTopic match; broad footwear discussion"),
    ]
    for x, label, sub in tier_b_examples:
        make_box(ax, x, 22, 30, 10, label, sub=sub, fontsize=9.5, edge="#666666")

    # Bottom explanation
    ax.text(50, 8,
            "Tier A briefs guide the customer to add their name in a citation-ready context.\n"
            "Tier B briefs guide the customer to become the topic authority before competitors do.\n"
            "Both include community norms guidance + Risk Level indicator.",
            ha='center', fontsize=10, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#ffffff', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/forum_tiers.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: forum_tiers.png")


if __name__ == "__main__":
    diagram_pipeline()
    diagram_tiers()
    print("\nAll diagrams generated.")
