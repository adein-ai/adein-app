"""Generate minimalistic workflow diagram for ClerAEO V1 spec."""

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUTPUT = "/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/workflow_diagram.png"

# ── Setup ──────────────────────────────────────────────────────────────────
fig, ax = plt.subplots(figsize=(11, 14), dpi=200)
ax.set_xlim(0, 100)
ax.set_ylim(0, 140)
ax.axis('off')

# Colors — strictly minimal grayscale
BG = "#ffffff"
BOX = "#ffffff"
BOX_EDGE = "#000000"
GROUP_BG = "#f7f7f7"
GROUP_EDGE = "#888888"
TEXT = "#000000"
MUTED = "#555555"
LINE = "#000000"

# ── Drawing helpers ────────────────────────────────────────────────────────
def box(x, y, w, h, label, sub=None, fill=BOX, edge=BOX_EDGE, lw=1.2, fontsize=9):
    rect = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.06,rounding_size=0.4",
        linewidth=lw, edgecolor=edge, facecolor=fill,
    )
    ax.add_patch(rect)
    if sub:
        ax.text(x + w/2, y + h/2 + 0.7, label, ha='center', va='center',
                fontsize=fontsize, fontweight='bold', color=TEXT)
        ax.text(x + w/2, y + h/2 - 1.1, sub, ha='center', va='center',
                fontsize=fontsize - 2, color=MUTED, style='italic')
    else:
        ax.text(x + w/2, y + h/2, label, ha='center', va='center',
                fontsize=fontsize, fontweight='bold', color=TEXT)

def group(x, y, w, h, label):
    rect = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.2,rounding_size=0.6",
        linewidth=0.8, edgecolor=GROUP_EDGE, facecolor=GROUP_BG,
        linestyle='--',
    )
    ax.add_patch(rect)
    ax.text(x + 0.8, y + h - 1.4, label, ha='left', va='center',
            fontsize=8.5, fontweight='bold', color=MUTED, style='italic')

def arrow(x1, y1, x2, y2, label=None, style="-|>", lw=1.2):
    ar = FancyArrowPatch(
        (x1, y1), (x2, y2),
        arrowstyle=style, mutation_scale=14,
        linewidth=lw, color=LINE,
    )
    ax.add_patch(ar)
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        ax.text(mx + 1, my, label, fontsize=7.5, color=MUTED, style='italic')

# ── Title ──────────────────────────────────────────────────────────────────
ax.text(50, 137, "ClerAEO Recommendation Engine — Workflow",
        ha='center', fontsize=13, fontweight='bold', color=TEXT)
ax.text(50, 135, "V1 — daily refresh, lazy brief generation, 5 dashboard outputs",
        ha='center', fontsize=8.5, color=MUTED, style='italic')

# ── Layer 1: Existing Dashboard ────────────────────────────────────────────
box(28, 124, 44, 5.5, "Existing ClerAEO Dashboard",
    sub="Visibility • Citations • LLM Matrix • Competitors", fontsize=10)

arrow(50, 123.5, 50, 119.5, label="reads")

# ── Layer 2: Recommendation Service (the big group) ────────────────────────
group(4, 47, 92, 72, "RECOMMENDATION SERVICE (Python / FastAPI)")

# Inputs row (top of group)
box(8, 108, 25, 7, "Gap Detector",
    sub="Citation • LLM-matrix • Topic\nDecay • Cannibalization", fontsize=8.5)
box(37.5, 108, 25, 7, "GEO Audit Engine",
    sub="Crawlability • Schema\nStructure • Entities • Authority", fontsize=8.5)
box(67, 108, 25, 7, "Forum Monitor",
    sub="Reddit + Quora\nThread analysis", fontsize=8.5)

# Converging arrows to Opportunity Store
arrow(20.5, 107.5, 40, 100, lw=1.0)
arrow(50, 107.5, 50, 100, lw=1.0)
arrow(79.5, 107.5, 60, 100, lw=1.0)

# Opportunity Store
box(34, 91, 32, 7, "Opportunity Store",
    sub="Dedupe • Rank • Tag (type, platform, intent)", fontsize=9)

arrow(50, 90.5, 50, 84)

# Brief Generator
box(28, 75, 44, 7, "Brief Generator (Lazy)",
    sub="Claude Sonnet 4.6 → Opus 4.8 routing\nParagraph briefs • brand kit • competitor scrape",
    fontsize=9)

arrow(50, 74.5, 50, 68)

# Freshness Validator
box(28, 60, 44, 6, "Freshness Validator",
    sub="Nightly re-check • Auto-archive resolved opportunities", fontsize=9)

arrow(50, 59.5, 50, 53.5)

# Prompt Discovery
box(28, 48, 44, 5, "Prompt Discovery Engine",
    sub="Win-adjacent • Competitor mining • Negative recs", fontsize=9)

# Exit arrow out of group
arrow(50, 46.5, 50, 42, label="routes to")

# ── Layer 3: Output to Dashboard ───────────────────────────────────────────
group(4, 24, 92, 18, "DASHBOARD OUTPUT SURFACES")

surfaces = [
    (8,  32, "Opportunities"),
    (24, 32, "Articles"),
    (40, 32, "Site Health"),
    (56, 32, "Issues"),
    (72, 32, "Prompt Research"),
    (40, 25.5, "Tasks"),
]
for x, y, name in surfaces:
    box(x, y, 14, 4, name, fontsize=8.5)

# ── Layer 4: Attribution Loop ──────────────────────────────────────────────
arrow(50, 23.5, 50, 18, label="user ships rec")

box(28, 11, 44, 6.5, "Attribution Tracker",
    sub="Pre-snapshot • +7/+14/+21/+28 day deltas → lift on rec card",
    fontsize=9)

# Feedback loop arrow back up
arrow(72, 14, 96, 14, lw=1.0)
arrow(96, 14, 96, 95, lw=1.0)
arrow(96, 95, 67, 95, label="feedback loop", lw=1.0)

# ── Caption ────────────────────────────────────────────────────────────────
ax.text(50, 7, "Solid arrows = data flow. Dashed boxes = service boundaries.",
        ha='center', fontsize=8, color=MUTED, style='italic')
ax.text(50, 5, "All daily-refresh paths run automatically. Brief Generator fires only on user open (lazy).",
        ha='center', fontsize=8, color=MUTED, style='italic')

# ── Save ───────────────────────────────────────────────────────────────────
plt.savefig(OUTPUT, dpi=200, bbox_inches='tight', facecolor='white', pad_inches=0.3)
print(f"Diagram saved: {OUTPUT}")
