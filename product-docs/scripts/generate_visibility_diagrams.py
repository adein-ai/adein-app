"""Generate all diagrams for the Visibility deep-dive doc."""

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle

ASSETS = "/Users/tejsuniverse/Claude Code/ClerAEO/assets"

# Shared palette — darker for readability
BG = "#ffffff"
TEXT = "#000000"
MUTED = "#2a2a2a"        # near-black for subtitles
CAPTION = "#333333"       # for arrow labels
LINE = "#000000"
LIGHT_BG = "#f0f0f0"
ACCENT = "#cccccc"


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
# Diagram 1: End-to-end visibility pipeline
# ─────────────────────────────────────────────────────────────────────────────
def diagram_pipeline():
    fig, ax = plt.subplots(figsize=(10, 11), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 110)
    ax.axis('off')

    ax.text(50, 107, "Visibility Score — End-to-End Pipeline", ha='center',
            fontsize=13, fontweight='bold')
    ax.text(50, 104.5, "From LLM call to dashboard display", ha='center',
            fontsize=9, color=MUTED, style='italic')

    # Layer 1: Inputs
    make_box(ax, 5, 90, 28, 8, "Tracked Prompts",
             sub="15 prompts × per brand\n(customer-defined)", fontsize=10)
    make_box(ax, 36, 90, 28, 8, "5 LLMs",
             sub="ChatGPT • Perplexity • Gemini\nClaude • Copilot", fontsize=10)
    make_box(ax, 67, 90, 28, 8, "Daily Schedule",
             sub="2 samples per LLM\nper prompt per day", fontsize=10)

    # Arrows down
    make_arrow(ax, 19, 89.5, 50, 83)
    make_arrow(ax, 50, 89.5, 50, 83)
    make_arrow(ax, 81, 89.5, 50, 83)

    # Layer 2: API call execution
    make_box(ax, 20, 74, 60, 8, "Call LLM API → get response",
             sub="150 API calls per brand per day (15 × 5 × 2)", fontsize=10)

    make_arrow(ax, 50, 73.5, 50, 67)

    # Layer 3: Parse response
    make_box(ax, 12, 58, 76, 8, "Parse Response",
             sub="Detect brand mention • Extract position • Capture cited URLs",
             fontsize=10)

    make_arrow(ax, 50, 57.5, 50, 51)

    # Layer 4: Store sample
    make_box(ax, 20, 42, 60, 8, "Store Sample in DB",
             sub="Timestamped row: brand_mentioned, position, citations[], etc.",
             fontsize=10)

    make_arrow(ax, 50, 41.5, 50, 35, label="aggregate")

    # Layer 5: Rolling window aggregation
    make_box(ax, 12, 26, 76, 8, "Rolling 7-Day Aggregation (no new API calls)",
             sub="Pull last 7 days of stored samples • Filter by view (brand / LLM / topic)",
             fontsize=10)

    make_arrow(ax, 50, 25.5, 50, 19)

    # Layer 6: Compute composite
    make_box(ax, 6, 10, 88, 8, "Compute Composite Score",
             sub="visibility = (mention_rate × 0.50) + (position_quality × 0.30) + (llm_coverage × 0.20)",
             fontsize=10)

    make_arrow(ax, 50, 9.5, 50, 4)

    # Layer 7: Display
    make_box(ax, 25, 0, 50, 4, "Display on Dashboard",
             sub="With confidence ± range, composition breakdown",
             fontsize=10)

    plt.savefig(f"{ASSETS}/visibility_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_pipeline.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 2: Composite formula composition
# ─────────────────────────────────────────────────────────────────────────────
def diagram_composition():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 60)
    ax.axis('off')

    ax.text(50, 57, "Visibility Score — 3 Components Combined", ha='center',
            fontsize=13, fontweight='bold')
    ax.text(50, 54, "Each component scored 0–100, then weighted average",
            ha='center', fontsize=9, color=MUTED, style='italic')

    # Three component boxes stacked vertically on left
    components = [
        (35, "MENTION RATE", "How often brand appears at all", "50%"),
        (22, "POSITION QUALITY", "How prominent when mentioned", "30%"),
        (9, "LLM COVERAGE", "How many LLMs brand appears on", "20%"),
    ]

    for y, label, desc, weight in components:
        # Component box
        rect = FancyBboxPatch((5, y), 36, 10, boxstyle="round,pad=0.08,rounding_size=0.4",
                              linewidth=1.3, edgecolor="#000000", facecolor="#ffffff")
        ax.add_patch(rect)
        ax.text(7, y + 7, label, fontsize=9.5, fontweight='bold')
        ax.text(7, y + 4.5, desc, fontsize=8, color=MUTED)
        ax.text(7, y + 1.8, f"Weight: {weight}", fontsize=8.5, fontweight='bold')

        # Arrow to formula box
        make_arrow(ax, 42, y + 5, 56, 22, lw=1.0)

    # Composite formula box (right side)
    rect = FancyBboxPatch((57, 14), 24, 18, boxstyle="round,pad=0.08,rounding_size=0.4",
                          linewidth=1.5, edgecolor="#000000", facecolor=LIGHT_BG)
    ax.add_patch(rect)
    ax.text(69, 29, "COMPOSITE", ha='center', fontsize=10, fontweight='bold')
    ax.text(69, 26, "─────────────", ha='center', fontsize=7, color=MUTED)
    ax.text(69, 23, "(M × 0.50)", ha='center', fontsize=9, family='monospace')
    ax.text(69, 20.5, "+ (P × 0.30)", ha='center', fontsize=9, family='monospace')
    ax.text(69, 18, "+ (L × 0.20)", ha='center', fontsize=9, family='monospace')
    ax.text(69, 15.5, "─────────────", ha='center', fontsize=7, color=MUTED)

    # Arrow to score
    make_arrow(ax, 81, 23, 87, 23, lw=1.4)

    # Final score box
    rect = FancyBboxPatch((87, 17), 11, 12, boxstyle="round,pad=0.08,rounding_size=0.4",
                          linewidth=1.5, edgecolor="#000000", facecolor="#ffffff")
    ax.add_patch(rect)
    ax.text(92.5, 25, "Score", ha='center', fontsize=8.5, color=MUTED)
    ax.text(92.5, 21, "0–100", ha='center', fontsize=13, fontweight='bold')

    # Worked example at bottom
    ax.text(50, 4.5, "Acme example:  75 × 0.50  +  72 × 0.30  +  80 × 0.20  =  75",
            ha='center', fontsize=9.5, family='monospace', color=TEXT, fontweight='bold')
    ax.text(50, 2, "(Mention 75%, Position quality 72, LLM coverage 4 of 5)",
            ha='center', fontsize=8, color=MUTED, style='italic')

    plt.savefig(f"{ASSETS}/visibility_composition.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_composition.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 3: Weight options comparison
# ─────────────────────────────────────────────────────────────────────────────
def diagram_weight_options():
    fig, ax = plt.subplots(figsize=(11, 6), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "Three Weight Options — Pick One", ha='center',
            fontsize=13, fontweight='bold')
    ax.text(50, 49, "Sum of weights = 100% in all options",
            ha='center', fontsize=9, color=MUTED, style='italic')

    options = [
        ("Option A: 50 / 30 / 20", "Balanced (recommended)", 8, [50, 30, 20]),
        ("Option B: 60 / 25 / 15", "Mention-Heavy", 38, [60, 25, 15]),
        ("Option C: 40 / 40 / 20", "Position-Aware", 68, [40, 40, 20]),
    ]

    for title, subtitle, x_start, weights in options:
        # Box header
        rect = FancyBboxPatch((x_start, 30), 26, 14, boxstyle="round,pad=0.06,rounding_size=0.4",
                              linewidth=1.2, edgecolor="#000000", facecolor="#ffffff")
        ax.add_patch(rect)
        ax.text(x_start + 13, 41, title, ha='center', fontsize=9, fontweight='bold')
        ax.text(x_start + 13, 38.5, subtitle, ha='center', fontsize=7.5,
                color=MUTED, style='italic')

        # Stacked bar
        labels = ["Mention", "Position", "LLM Cov"]
        colors = ["#000000", "#666666", "#bbbbbb"]
        bar_x = x_start + 1
        bar_y = 32
        bar_w = 24
        cur_x = bar_x
        for w, l, c in zip(weights, labels, colors):
            seg_w = (w / 100) * bar_w
            ax.add_patch(Rectangle((cur_x, bar_y), seg_w, 2.5,
                                    facecolor=c, edgecolor='white', linewidth=0.5))
            if seg_w >= 5:
                ax.text(cur_x + seg_w/2, bar_y + 1.25, f"{w}",
                        ha='center', va='center', fontsize=7,
                        color='white' if c != "#bbbbbb" else "black", fontweight='bold')
            cur_x += seg_w

        # Pros / Cons below
        pros_cons = {
            "Option A: 50 / 30 / 20": [
                "+ Balanced across signals",
                "+ Defensible and explainable",
                "− Position may be underweighted"
            ],
            "Option B: 60 / 25 / 15": [
                "+ Simple to explain",
                "+ Mention is most direct signal",
                "− Hides position quality differences"
            ],
            "Option C: 40 / 40 / 20": [
                "+ Position quality emphasized",
                "+ Matches buyer-intent research",
                "− Rare-mention brands look great"
            ]
        }

        for i, line in enumerate(pros_cons[title]):
            color = TEXT if line.startswith("+") else MUTED
            ax.text(x_start + 1, 26 - i * 2.5, line, fontsize=7.5, color=color)

    plt.savefig(f"{ASSETS}/visibility_weight_options.png", dpi=180,
                bbox_inches='tight', facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_weight_options.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 4: Position decay curves
# ─────────────────────────────────────────────────────────────────────────────
def diagram_position_decay():
    fig, ax = plt.subplots(figsize=(10, 6), dpi=180)
    positions = np.arange(1, 11)

    linear = np.maximum(0, (10 - positions) / 9 * 100)
    harmonic = 100 / positions
    exponential = 100 * 0.7 ** (positions - 1)

    ax.plot(positions, linear, 'o-', color='#000000', label='Linear: (10−p)/9 × 100',
            linewidth=1.8, markersize=7)
    ax.plot(positions, harmonic, 's--', color='#555555', label='Harmonic: 100/p',
            linewidth=1.8, markersize=7)
    ax.plot(positions, exponential, '^:', color='#999999', label='Exponential: 100 × 0.7^(p−1)',
            linewidth=1.8, markersize=7)

    ax.set_xlabel('Position when mentioned', fontsize=10)
    ax.set_ylabel('Position Quality Score', fontsize=10)
    ax.set_title('Position Quality — 3 Decay Function Options',
                 fontsize=12, fontweight='bold', pad=15)
    ax.legend(loc='upper right', fontsize=9, frameon=False)
    ax.set_xticks(positions)
    ax.set_yticks([0, 25, 50, 75, 100])
    ax.grid(True, axis='y', linestyle=':', linewidth=0.5, color='#cccccc')
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.spines['left'].set_color('#888888')
    ax.spines['bottom'].set_color('#888888')

    # Annotation
    ax.text(5.5, 110,
            "Linear: smooth drop, treats early/late gaps equally\n"
            "Harmonic: steep early drop, matches CTR research (recommended)\n"
            "Exponential: tunable, position-1 dominates",
            fontsize=8, color=MUTED, style='italic',
            ha='center', va='center',
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f5f5f5', edgecolor='#cccccc'))

    plt.subplots_adjust(top=0.85)
    plt.savefig(f"{ASSETS}/visibility_position_decay.png", dpi=180,
                bbox_inches='tight', facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_position_decay.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 5: Rolling window
# ─────────────────────────────────────────────────────────────────────────────
def diagram_rolling_window():
    fig, ax = plt.subplots(figsize=(11, 5), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 35)
    ax.axis('off')

    ax.text(50, 33, "7-Day Rolling Window with Sample Reuse", ha='center',
            fontsize=13, fontweight='bold')
    ax.text(50, 30.5, "Each day adds new samples; old samples reused across windows",
            ha='center', fontsize=9, color=MUTED, style='italic')

    # Days timeline
    days = list(range(11))
    day_positions = [10 + i * 8 for i in days]

    for d, x in zip(days, day_positions):
        # Day label
        ax.text(x, 5, f"Day {d}", ha='center', fontsize=8, color=MUTED)
        # Sample dot
        ax.add_patch(plt.Circle((x, 13), 0.9, facecolor='#000000', edgecolor='none'))

    # Connect with line
    ax.plot([day_positions[0], day_positions[-1]], [13, 13], color='#cccccc',
            linewidth=0.8, zorder=0)

    # Window A: Day 0-7
    rect_a = Rectangle((day_positions[0] - 3, 18), day_positions[7] - day_positions[0] + 6, 4,
                        facecolor='none', edgecolor='#000000', linewidth=1.2, linestyle='--')
    ax.add_patch(rect_a)
    ax.text((day_positions[0] + day_positions[7]) / 2, 23.5,
            "Window A (Day 0–7)", ha='center', fontsize=8.5, fontweight='bold')

    # Window B: Day 4-10
    rect_b = Rectangle((day_positions[4] - 3, 9), day_positions[10] - day_positions[4] + 6, 4,
                        facecolor='none', edgecolor='#555555', linewidth=1.2, linestyle=':')
    ax.add_patch(rect_b)
    ax.text((day_positions[4] + day_positions[10]) / 2, 6.5,
            "Window B (Day 4–10)", ha='center', fontsize=8.5, fontweight='bold',
            color='#555555')

    # Highlight overlap
    overlap_start = day_positions[4] - 2
    overlap_end = day_positions[7] + 2
    ax.add_patch(Rectangle((overlap_start, 11), overlap_end - overlap_start, 4,
                            facecolor='#f0f0f0', edgecolor='none', alpha=0.7, zorder=-1))

    ax.text((day_positions[4] + day_positions[7]) / 2, 27,
            "Days 4–7: shared across both windows.\nNo extra API calls.",
            ha='center', fontsize=8, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.3', facecolor='#ffffff', edgecolor='#000000'))

    plt.savefig(f"{ASSETS}/visibility_rolling_window.png", dpi=180,
                bbox_inches='tight', facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_rolling_window.png")


# ─────────────────────────────────────────────────────────────────────────────
# Diagram 6: Confidence decision tree
# ─────────────────────────────────────────────────────────────────────────────
def diagram_confidence_tree():
    fig, ax = plt.subplots(figsize=(10, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 60)
    ax.axis('off')

    ax.text(50, 57, "Confidence Indicator Decision Tree", ha='center',
            fontsize=13, fontweight='bold')
    ax.text(50, 54, "What to show on the dashboard given available sample data",
            ha='center', fontsize=9, color=MUTED, style='italic')

    # Root
    rect = FancyBboxPatch((35, 44), 30, 6, boxstyle="round,pad=0.06,rounding_size=0.4",
                          linewidth=1.2, edgecolor="#000000", facecolor=LIGHT_BG)
    ax.add_patch(rect)
    ax.text(50, 47, "Visibility score request", ha='center', fontsize=9.5, fontweight='bold')

    # Branch 1
    make_arrow(ax, 50, 43.5, 25, 38, label="< 3 days data")
    rect = FancyBboxPatch((10, 32), 30, 6, boxstyle="round,pad=0.06,rounding_size=0.4",
                          linewidth=1.2, edgecolor="#000000", facecolor="#ffffff")
    ax.add_patch(rect)
    ax.text(25, 36, "LOW", ha='center', fontsize=9, fontweight='bold')
    ax.text(25, 33.5, "Display: \"Collecting baseline...\"", ha='center', fontsize=7.5, color=MUTED)

    # Branch 2
    make_arrow(ax, 50, 43.5, 50, 38, label="3-6 days data")
    rect = FancyBboxPatch((35, 32), 30, 6, boxstyle="round,pad=0.06,rounding_size=0.4",
                          linewidth=1.2, edgecolor="#000000", facecolor="#ffffff")
    ax.add_patch(rect)
    ax.text(50, 36, "MEDIUM", ha='center', fontsize=9, fontweight='bold')
    ax.text(50, 33.5, "Display: \"72.5% (±6%)\"", ha='center', fontsize=7.5, color=MUTED)

    # Branch 3
    make_arrow(ax, 50, 43.5, 75, 38, label="≥ 7 days data")
    rect = FancyBboxPatch((60, 32), 30, 6, boxstyle="round,pad=0.06,rounding_size=0.4",
                          linewidth=1.2, edgecolor="#000000", facecolor="#ffffff")
    ax.add_patch(rect)
    ax.text(75, 36, "HIGH", ha='center', fontsize=9, fontweight='bold')
    ax.text(75, 33.5, "Display: \"72.5% (±3%)\"", ha='center', fontsize=7.5, color=MUTED)

    # Visual indicators row
    ax.text(50, 25, "Visual Indicators on Score", ha='center',
            fontsize=10, fontweight='bold')

    # 3 examples
    examples = [
        (15, "Low", "○", "Collecting baseline..."),
        (50, "Medium", "◐", "72.5% (±6%)"),
        (85, "High", "●", "72.5% (±3%)"),
    ]
    for x, conf, dot, display in examples:
        ax.text(x, 20, dot, ha='center', fontsize=18, color='#000000')
        ax.text(x, 16, conf, ha='center', fontsize=9, fontweight='bold')
        ax.text(x, 13.5, display, ha='center', fontsize=8, color=MUTED, family='monospace')

    # Footer rule
    ax.text(50, 6,
            "Rule: never show false precision. If data is thin, say so.",
            ha='center', fontsize=8.5, color=TEXT, fontweight='bold', style='italic')

    plt.savefig(f"{ASSETS}/visibility_confidence_tree.png", dpi=180,
                bbox_inches='tight', facecolor='white', pad_inches=0.3)
    plt.close()
    print(f"Saved: visibility_confidence_tree.png")


# ─── Generate all ──────────────────────────────────────────────────────────
if __name__ == "__main__":
    diagram_pipeline()
    diagram_composition()
    diagram_weight_options()
    diagram_position_decay()
    diagram_rolling_window()
    diagram_confidence_tree()
    print("\nAll diagrams generated.")
