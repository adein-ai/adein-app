"""Generate diagrams for Attribution Tracker + Tasks Workflow deep-dive."""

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


# Diagram 1: Task Lifecycle State Machine
def diagram_task_lifecycle():
    fig, ax = plt.subplots(figsize=(11, 8), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 65)
    ax.axis('off')

    ax.text(50, 62, "Task Lifecycle — 4 States, Explicit Transitions",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 58.5, "Scorecard Fixed click auto-creates task. Un-ship allowed within 24h.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # 4 main states
    make_box(ax, 5, 42, 18, 10, "PENDING",
             sub="Auto-created on\nScorecard Fixed click", fontsize=10, fill=LIGHT_BG)
    make_box(ax, 29, 42, 18, 10, "IN PROGRESS",
             sub="User marks\nworking on it", fontsize=10)
    make_box(ax, 53, 42, 18, 10, "SHIPPED",
             sub="User confirms\ndone", fontsize=10)
    make_box(ax, 77, 42, 18, 10, "MEASURED",
             sub="Day-28 attribution\ncompleted", fontsize=10, fill=LIGHT_BG)

    # Main arrows
    make_arrow(ax, 23.5, 47, 29, 47, lw=1.3)
    make_arrow(ax, 47.5, 47, 53, 47, lw=1.3, label="pre-snapshot taken")
    make_arrow(ax, 71.5, 47, 77, 47, lw=1.3, label="day 28")

    # Skip in_progress path
    ax.annotate("", xy=(53, 41.5), xytext=(14, 41.5),
                arrowprops=dict(arrowstyle="-|>", color=LINE, lw=1.1, connectionstyle="arc3,rad=-0.3"))
    ax.text(35, 33, "Skip: user goes directly to Shipped", ha='center', fontsize=9, color=CAPTION, fontweight='bold', style='italic')

    # Un-ship path
    ax.annotate("", xy=(29, 43), xytext=(53, 43),
                arrowprops=dict(arrowstyle="-|>", color=LINE, lw=1.1, linestyle=":", connectionstyle="arc3,rad=0.3"))
    ax.text(41, 27, "Un-ship (within 24h only)", ha='center', fontsize=9, color=CAPTION, fontweight='bold', style='italic')

    # Terminal states
    make_box(ax, 15, 8, 24, 8, "ARCHIVED",
             sub="90 days + 7-day grace period expired",
             fontsize=10, fill=LIGHT_BG)
    make_box(ax, 55, 8, 30, 8, "UNMEASURABLE",
             sub="Baseline missing / prompt deleted /\ndata gaps > 30%",
             fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 14, 42, 27, 16, lw=1.0, label="90d timeout")
    make_arrow(ax, 62, 42, 68, 16, lw=1.0)

    plt.savefig(f"{ASSETS}/attribution_task_lifecycle.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: attribution_task_lifecycle.png")


# Diagram 2: Attribution Timeline
def diagram_attribution_timeline():
    fig, ax = plt.subplots(figsize=(11, 7), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 55)
    ax.axis('off')

    ax.text(50, 52, "Attribution Timeline — Pre + Day-28 Snapshot",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 48.5, "7-day rolling window each snapshot. No mid-window snapshots in V1.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Timeline base
    ax.plot([10, 90], [30, 30], color=LINE, linewidth=2)
    ax.plot([10, 10], [28, 32], color=LINE, linewidth=2)
    ax.plot([90, 90], [28, 32], color=LINE, linewidth=2)

    # Day markers
    day_positions = [10, 30, 50, 70, 90]
    day_labels = ["Day 0", "Day 7", "Day 14", "Day 21", "Day 28"]
    for pos, label in zip(day_positions, day_labels):
        ax.plot([pos, pos], [29, 31], color=LINE, linewidth=1)
        ax.text(pos, 26, label, ha='center', fontsize=9.5, fontweight='bold', color=TEXT)

    # Pre-snapshot indicator
    make_box(ax, 3, 35, 14, 8, "PRE-SNAPSHOT",
             sub="7-day rolling window\nending at ship time",
             fontsize=9, fill=LIGHT_BG)
    make_arrow(ax, 10, 34.5, 10, 32, lw=1.5)

    # No snapshots in middle
    ax.text(50, 38, "No mid-window snapshots V1",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold', style='italic')
    ax.text(50, 35, "(Week 1/2/3 deltas deferred to V1.5)",
            ha='center', fontsize=9, color=MUTED, style='italic')

    # Post-snapshot indicator
    make_box(ax, 83, 35, 14, 8, "POST-SNAPSHOT",
             sub="7-day rolling window\nending at day 28",
             fontsize=9, fill=LIGHT_BG)
    make_arrow(ax, 90, 34.5, 90, 32, lw=1.5)

    # Delta computation below
    ax.text(50, 20, "Lift % = (post_visibility - pre_visibility) / pre_visibility × 100",
            ha='center', fontsize=10, fontweight='bold', color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    # Notes
    ax.text(50, 12,
            "If sample completeness < 70% during window → mark low confidence\n"
            "If tier changed during window → mark low confidence\n"
            "If |lift| < 5% → \"no measurable change\"",
            ha='center', fontsize=9, color=TEXT,
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#ffffff', edgecolor='#333333', linewidth=1))

    plt.savefig(f"{ASSETS}/attribution_timeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: attribution_timeline.png")


if __name__ == "__main__":
    diagram_task_lifecycle()
    diagram_attribution_timeline()
    print("\nAll diagrams generated.")
