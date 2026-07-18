"""Generate diagrams for Brief Generator + Brand Kit deep-dive."""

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


# Diagram 1: Brief Generation Pipeline
def diagram_generation_pipeline():
    fig, ax = plt.subplots(figsize=(11, 12), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 105)
    ax.axis('off')

    ax.text(50, 102, "Brief Generation Pipeline — Lazy On Scorecard Open",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 98, "Cost cap check first. Cached system prompt = brand kit + boilerplate (>2K tokens).",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Trigger
    make_box(ax, 30, 88, 40, 7, "User clicks scorecard",
             sub="Weekly limit check enforced separately", fontsize=10, fill=LIGHT_BG)

    make_arrow(ax, 50, 87.5, 50, 82)

    # Cost cap check
    make_box(ax, 25, 74, 50, 7, "check_cost_cap(account_id)",
             sub="Blocks generation if daily LLM cap hit", fontsize=10)

    make_arrow(ax, 50, 73.5, 50, 68)

    # Prompt assembly
    make_box(ax, 5, 55, 42, 12, "Assemble System Prompt (CACHED)",
             sub="Brand Kit paste + our stable boilerplate\n= ~2K+ tokens, byte-stable per account\nSame across all 5 rec types",
             fontsize=11, fill=LIGHT_BG)

    make_box(ax, 53, 55, 42, 12, "Assemble User Prompt (NOT cached)",
             sub="Rec type framing + opportunity details\n(prompt-specific data varies per call)",
             fontsize=11)

    make_arrow(ax, 26, 54.5, 40, 46, lw=1.2)
    make_arrow(ax, 74, 54.5, 60, 46, lw=1.2)

    # LLM call
    make_box(ax, 25, 34, 50, 12, "Claude Sonnet 4.6",
             sub="max_tokens: 500 (prose) or 800 (schema fix)\ncache_control: ephemeral on system prompt",
             fontsize=11)

    make_arrow(ax, 50, 33.5, 50, 25)

    # Truncation check
    make_box(ax, 20, 15, 60, 10, "Truncation guard",
             sub="If stop_reason == \"max_tokens\":\nretry once with uncapped tokens for this brief only",
             fontsize=10)

    make_arrow(ax, 50, 14.5, 50, 8)

    # Result
    make_box(ax, 30, 0, 40, 8, "Brief displayed to user",
             sub="Log tokens to usage_ledger", fontsize=10, fill=LIGHT_BG)

    plt.savefig(f"{ASSETS}/briefgen_pipeline.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: briefgen_pipeline.png")


# Diagram 2: Brand Kit Architecture (cached system prompt)
def diagram_brand_kit():
    fig, ax = plt.subplots(figsize=(11, 8), dpi=180)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 65)
    ax.axis('off')

    ax.text(50, 62, "Brand Kit Architecture — Enabling Prompt Caching",
            ha='center', fontsize=14, fontweight='bold', color=TEXT)
    ax.text(50, 58.5, "Customer paste alone won't reach 2K tokens. We concat with stable boilerplate.",
            ha='center', fontsize=10, color=CAPTION, fontweight='bold')

    # Customer paste
    make_box(ax, 5, 40, 30, 10, "Customer Brand Kit",
             sub="Free-text paste at onboarding\nCap: 5,000 characters\nTypical: 200-800 tokens",
             fontsize=10)

    # Plus operator
    ax.text(38, 46, "+", ha='center', fontsize=24, fontweight='bold', color=TEXT)

    # Our boilerplate
    make_box(ax, 42, 40, 30, 10, "Our Boilerplate",
             sub="Formatting rules, tone guardrails,\nexample structure — ~1,500 tokens\nStable per account, versioned",
             fontsize=10, fill=LIGHT_BG)

    # Equals
    ax.text(75, 46, "=", ha='center', fontsize=24, fontweight='bold', color=TEXT)

    # Result
    make_box(ax, 79, 40, 18, 10, "System Prompt",
             sub="~2,000+ tokens\nCACHEABLE ✓",
             fontsize=10, fill=LIGHT_BG)

    # Big arrow down
    make_arrow(ax, 50, 39.5, 50, 30, lw=1.6, label="cached across all 5 rec types + all briefs for this account")

    # Cache behavior
    make_box(ax, 10, 15, 80, 12, "Anthropic Prompt Cache",
             sub="Read: 0.1x base rate (90% off) when hit\nWrite: 1.25x base rate on cache miss\nTTL: 5 min default (extends with recent use)\nBrand Kit edit → cache invalidates, next brief re-writes cache",
             fontsize=11)

    # Bottom note
    ax.text(50, 5,
            "Rec-type specifics stay in USER prompt (varies per call) — never break the system-prompt cache.",
            ha='center', fontsize=10, color=TEXT, fontweight='bold',
            bbox=dict(boxstyle='round,pad=0.5', facecolor='#f0f0f0', edgecolor='#000000', linewidth=1.2))

    plt.savefig(f"{ASSETS}/briefgen_brandkit.png", dpi=180, bbox_inches='tight',
                facecolor='white', pad_inches=0.3)
    plt.close()
    print("Saved: briefgen_brandkit.png")


if __name__ == "__main__":
    diagram_generation_pipeline()
    diagram_brand_kit()
    print("\nAll diagrams generated.")
