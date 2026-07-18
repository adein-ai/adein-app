"""ClerAEO Recommendation Engine — V1 Engineering Spec PDF generator."""

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch, cm
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    PageBreak, KeepTogether
)

OUTPUT = "/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/ClerAEO_V1_EngineeringSpec.pdf"

# Minimal palette — black, white, grays only
BLACK = colors.HexColor("#000000")
TEXT = colors.HexColor("#1a1a1a")
MUTED = colors.HexColor("#666666")
LINE = colors.HexColor("#cccccc")
LIGHT_BG = colors.HexColor("#f5f5f5")
WHITE = colors.HexColor("#ffffff")

doc = SimpleDocTemplate(
    OUTPUT,
    pagesize=A4,
    leftMargin=1.8*cm,
    rightMargin=1.8*cm,
    topMargin=1.8*cm,
    bottomMargin=1.8*cm,
    title="ClerAEO V1 Engineering Spec",
    author="Product",
)

styles = getSampleStyleSheet()

title_style = ParagraphStyle(
    "Title", parent=styles["Title"],
    fontName="Helvetica-Bold", fontSize=20, leading=24,
    textColor=BLACK, spaceAfter=4, alignment=TA_LEFT,
)
subtitle_style = ParagraphStyle(
    "Subtitle", parent=styles["Normal"],
    fontName="Helvetica", fontSize=10, leading=14,
    textColor=MUTED, spaceAfter=18, alignment=TA_LEFT,
)
h1 = ParagraphStyle(
    "H1", parent=styles["Heading1"],
    fontName="Helvetica-Bold", fontSize=14, leading=18,
    textColor=BLACK, spaceBefore=18, spaceAfter=8,
)
h2 = ParagraphStyle(
    "H2", parent=styles["Heading2"],
    fontName="Helvetica-Bold", fontSize=11, leading=15,
    textColor=BLACK, spaceBefore=12, spaceAfter=6,
)
body = ParagraphStyle(
    "Body", parent=styles["Normal"],
    fontName="Helvetica", fontSize=9.5, leading=14,
    textColor=TEXT, spaceAfter=6,
)
small = ParagraphStyle(
    "Small", parent=styles["Normal"],
    fontName="Helvetica", fontSize=8.5, leading=12,
    textColor=MUTED, spaceAfter=4,
)
bullet = ParagraphStyle(
    "Bullet", parent=body,
    leftIndent=12, bulletIndent=0, spaceAfter=3,
)

def section_rule():
    return Table(
        [[" "]], colWidths=[17*cm], rowHeights=[1],
        style=TableStyle([
            ("LINEABOVE", (0, 0), (-1, -1), 0.5, LINE),
        ])
    )

def table(data, col_widths, header=True, first_col_bold=False):
    style = [
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("TEXTCOLOR", (0, 0), (-1, -1), TEXT),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LINEBELOW", (0, 0), (-1, 0), 0.75, BLACK),
        ("LINEBELOW", (0, -1), (-1, -1), 0.5, LINE),
        ("LINEBELOW", (0, 1), (-1, -2), 0.25, LINE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, LIGHT_BG]),
    ]
    if header:
        style.append(("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"))
        style.append(("TEXTCOLOR", (0, 0), (-1, 0), BLACK))
        style.append(("BACKGROUND", (0, 0), (-1, 0), WHITE))
    if first_col_bold:
        style.append(("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"))
    return Table(data, colWidths=col_widths, style=TableStyle(style), repeatRows=1 if header else 0)


story = []

# ─── Title ──────────────────────────────────────────────────────────────────
story.append(Paragraph("ClerAEO Recommendation Engine", title_style))
story.append(Paragraph("V1 Engineering Specification — Internal Document", subtitle_style))

# ─── 1. Overview ────────────────────────────────────────────────────────────
story.append(Paragraph("1. Overview", h1))
story.append(Paragraph(
    "Recommendation engine built on top of the existing ClerAEO dashboard. "
    "Surfaces ranked opportunities, paragraph-level briefs, per-page audit scores, "
    "and attribution data. Plugs into existing dashboard sections "
    "(<b>Opportunities, Articles, Site Health, Issues, Tasks, Prompt Research</b>) — "
    "no net-new UI surfaces required for V1.",
    body
))
story.append(Paragraph(
    "<b>ICP:</b> D2C agencies managing multiple brands. "
    "<b>Refresh rate:</b> daily. "
    "<b>Brief format:</b> paragraph-length suggestions, ~7 per brand per week. "
    "<b>Build window:</b> 4–5 weeks.",
    body
))

# ─── 2. Tech Stack ──────────────────────────────────────────────────────────
story.append(Paragraph("2. Tech Stack", h1))
stack_data = [
    ["Layer", "Choice", "Status"],
    ["Frontend", "Next.js + React + TypeScript + Tailwind", "Existing"],
    ["API backend", "Node.js + TypeScript", "Existing"],
    ["Recommender service", "Python + FastAPI (new microservice)", "New"],
    ["Primary DB", "PostgreSQL + pgvector extension", "Existing + extension"],
    ["Job orchestration", "BullMQ (Redis-backed)", "New"],
    ["Cache + queue", "Redis", "Existing"],
    ["Crawler / renderer", "Playwright (headless Chromium)", "Existing — reuse"],
    ["LLM router", "Claude Sonnet 4.6 (default) → Opus 4.8 (hard briefs only)", "New"],
    ["Embeddings", "OpenAI text-embedding-3-small", "New"],
    ["Analytics", "Postgres materialized views (V1) → ClickHouse later", "Existing"],
    ["Observability", "OpenTelemetry + Sentry", "Existing"],
]
story.append(table(stack_data, [3.5*cm, 9.5*cm, 4*cm], first_col_bold=True))

# ─── 3. V1 Feature Catalog ──────────────────────────────────────────────────
story.append(Paragraph("3. Feature Catalog", h1))
story.append(Paragraph(
    "Every feature carries a tag. <b>V1</b> = ship in 4–5 week build window. "
    "<b>V1.5</b> = ship 4–6 weeks after V1 launch. <b>V2</b> = parked.",
    small
))

story.append(Paragraph("3.1 Recommendation Types", h2))
story.append(Paragraph(
    "Cost column shows marginal LLM cost per brand per month (daily refresh, after optimization). "
    "Multiple rec types share underlying engines — see 3.2 for engine-level totals.",
    small
))
rec_types = [
    ["Type", "Output", "$/brand/mo", "Tag"],
    ["Content gap", "Paragraph brief: \"Write article on X\" + key sections", "$0.05", "V1"],
    ["On-page rewrite", "Paragraph brief: rewritten intro / FAQ / H2s", "$0.03", "V1"],
    ["Schema fix", "JSON-LD block + 1-line integration note", "$0.01", "V1"],
    ["Freshness / decay", "Paragraph brief: refresh spots on stale page", "$0.03", "V1"],
    ["Per-LLM platform-specific", "Paragraph brief targeting specific engine (Copilot, etc.)", "$0.05", "V1"],
    ["Prompt recommendation", "List of suggested prompts to add to tracking", "$0.18", "V1"],
    ["Negative prompt rec", "List of tracked prompts to drop (underperforming)", "$0.02", "V1"],
    ["Reddit / Quora engage", "Thread URL + suggested comment angle (paragraph)", "$0.90", "V1"],
    ["Cannibalization fix", "Two URLs flagged + consolidation guidance", "$0.03", "V1"],
    ["Competitor prompt mining", "Queries competitor wins that customer doesn't track", "$0.50", "V1"],
    ["Win-adjacent expansion", "Queries adjacent to ones customer already wins", "$0.05", "V1"],
    ["Intent / funnel balance", "Flag when tracked prompts skew branded BOFU", "$0.03", "V1"],
    ["Entity gap", "Entities competitor covers that customer doesn't", "$0.10", "V1.5"],
    ["Brand perception shift", "Suggested narrative shift based on LLM descriptions", "—", "V2"],
    ["Journalist pitch", "Reporter name + outlet + pitch angle", "—", "V2"],
    ["Seasonality timing", "Surface seasonal prompts at the right month", "—", "V2"],
    ["Real-time trending", "Daily news / social scan for emerging queries", "—", "V2"],
]
story.append(table(rec_types, [4*cm, 8.5*cm, 2*cm, 1.5*cm], first_col_bold=True))

story.append(Paragraph("3.2 Engine Components", h2))
story.append(Paragraph(
    "Cost column shows recurring LLM + compute cost per brand per month (daily refresh, "
    "after optimization: prompt caching, batch API, Haiku for simple tasks, shared crawls, "
    "lazy generation).",
    small
))
components = [
    ["Component", "Role", "$/brand/mo", "Tag"],
    ["Gap Detector", "Deterministic rules → opportunity rows", "$0.00", "V1"],
    ["GEO Audit Engine", "Per-page 0–100 scoring (6 dimensions)", "$0.50", "V1"],
    ["Brief Generator", "Paragraph briefs via Claude (Sonnet → Opus routing)", "$0.12", "V1"],
    ["Freshness Validator", "Nightly re-check; auto-archive resolved", "$0.03", "V1"],
    ["Attribution Tracker", "Pre/post-ship visibility snapshots", "$0.00", "V1"],
    ["Forum Monitor", "Reddit + Quora scrape and analysis", "$0.90", "V1"],
    ["Prompt Discovery Engine", "Onboarding + ongoing prompt recs", "$0.18", "V1"],
    ["Competitor Prompt Mining", "Reverse-extract queries from competitor citations", "$0.50", "V1"],
    ["Semantic Clustering", "Embeddings-based prompt + entity dedup", "$0.03", "V1"],
    ["Intent / Funnel Classifier", "LLM-tagged on every prompt (cached)", "$0.03", "V1"],
    ["Cannibalization Detector", "Site-crawl overlap analysis", "$0.03", "V1"],
    ["Content Hash Validator", "Anti-hallucination guard for competitor refs", "$0.00", "V1"],
    ["V1 Recommender Subtotal", "Sum of V1 components above", "$2.32", "V1"],
    ["YouTube Monitor", "Video citation analysis", "—", "V2"],
    ["Agentic Executor", "Auto-publish briefs to CMS", "—", "V2"],
    ["ML Ranker", "Replaces hand-tuned scoring with trained model", "—", "V2"],
]
story.append(table(components, [4.5*cm, 8*cm, 2*cm, 1.5*cm], first_col_bold=True))

story.append(PageBreak())

# ─── 4. UI Surfaces ─────────────────────────────────────────────────────────
story.append(Paragraph("4. UI Surface Mapping", h1))
story.append(Paragraph(
    "All V1 surfaces already exist as shells in the dashboard. Recommendation engine "
    "populates them — no new top-level nav items required.",
    body
))
ui_map = [
    ["Existing Surface", "Populated by", "Tag"],
    ["Actions → Opportunities", "Ranked opportunity feed (all rec types)", "V1"],
    ["Actions → Articles", "Paragraph briefs (~7/brand/week)", "V1"],
    ["On-Page → Site Health", "Per-page GEO Audit scores", "V1"],
    ["On-Page → Issues", "Page-level fix list from audit", "V1"],
    ["Prompts → Prompt Research", "Prompt recommendations + negative recs", "V1"],
    ["Tasks", "Accepted recs + status workflow", "V1"],
    ["Agent", "Agentic auto-execution", "V2"],
]
story.append(table(ui_map, [5.5*cm, 9*cm, 1.5*cm], first_col_bold=True))

# ─── 5. Data Sources ────────────────────────────────────────────────────────
story.append(Paragraph("5. Data Sources", h1))
story.append(Paragraph(
    "Cost shown per brand per month at small scale. \"Internal\" = already in stack, no marginal cost.",
    small
))
data_sources = [
    ["Source", "$/brand/mo", "Tag"],
    ["Existing dashboard data (visibility, citations, LLM matrix)", "Internal", "V1"],
    ["Customer site crawl (existing crawler)", "Internal", "V1"],
    ["Competitor scrapes (cited URLs)", "Internal", "V1"],
    ["Google Autocomplete API", "$0.00", "V1"],
    ["People Also Ask (SERP scrape)", "$0.00", "V1"],
    ["Reddit + Quora question mining", "$0.00", "V1"],
    ["Google Trends API", "$0.00", "V1"],
    ["Wikipedia pageviews API", "$0.00", "V1"],
    ["Customer Google Search Console (optional connection)", "$0.00", "V1"],
    ["Claude API (Sonnet 4.6 + Opus 4.8 routed)", "~$2.20", "V1"],
    ["OpenAI embeddings (text-embedding-3-small)", "$0.05", "V1"],
    ["Existing dashboard LLM cost (5 engines × prompts × daily)", "~$10.00", "V1"],
    ["Infra (hosting, DB, bandwidth)", "$0.50", "V1"],
    ["DataForSEO API (verified search volume)", "~$0.50", "V1.5"],
    ["YouTube Data API", "Free w/ quota", "V2"],
    ["Ahrefs / SEMrush API", "$5.00+", "V2"],
]
story.append(table(data_sources, [9.5*cm, 3*cm, 1.5*cm], first_col_bold=True))

# ─── 6. Data Model Additions ───────────────────────────────────────────────
story.append(Paragraph("6. Data Model Additions", h1))
story.append(Paragraph(
    "New tables added to existing Postgres schema. All tables include "
    "<b>account_id</b> (workspace isolation) and <b>brand_id</b> (per-brand "
    "isolation for agency accounts).",
    body
))

tables_data = [
    ["Table", "Purpose"],
    ["geo_audits", "Per-page audit results, weekly refresh, score by dimension + total"],
    ["opportunities", "Ranked opportunity rows — type, affected queries, impact score, status"],
    ["recommendations", "Brief + artifact per opportunity, model used, content hash for staleness"],
    ["rec_lift_snapshots", "Attribution: pre-ship and post-ship visibility per affected query"],
    ["rec_feedback", "Accept / reject / notes — feeds V2 ML ranker training data"],
    ["forum_threads", "Reddit + Quora threads scanned, mentions detected, scored"],
    ["tracked_prompts", "Extends existing — adds intent, funnel_stage, cluster_id, status"],
    ["prompt_recommendations", "Suggested prompts to add, with source + reasoning"],
]
story.append(table(tables_data, [4.5*cm, 11.5*cm], first_col_bold=True))

story.append(PageBreak())

# ─── 7. Build Sequence ──────────────────────────────────────────────────────
story.append(Paragraph("7. Build Sequence (4–5 weeks)", h1))
story.append(Paragraph(
    "Staffing: 1 backend engineer (Python) + 0.5 frontend engineer.",
    small
))
build = [
    ["Wk", "Deliverable", "Surfaces filled"],
    ["1", "Python recommender skeleton • Gap Detector (citation / LLM-matrix / topic / decay) • Opportunity Store • Intent + Funnel Classifier • Semantic Clustering", "Opportunities (first ranked list)"],
    ["2", "GEO Audit Engine (6-dim scorer, reuses crawler) • Cannibalization Detector • Brand Kit upload • Confidence scoring • Error handling + cost caps", "Site Health, Issues"],
    ["3", "Brief Generator (Sonnet → Opus routing, paragraph format) • Content Hash Validator • Brief delivery to Articles tab", "Articles"],
    ["4", "Forum Monitor (Reddit + Quora) • Prompt Discovery Engine • Competitor Prompt Mining • Win-adjacent • Negative recs", "Prompt Research"],
    ["5", "Attribution Tracker • Freshness Validator • Conflict resolver • Bulk actions • Email digest • Onboarding flow polish • Empty states", "Tasks + full integration"],
]
story.append(table(build, [1*cm, 10*cm, 5*cm], first_col_bold=True))

# ─── 8. Pricing Tiers ───────────────────────────────────────────────────────
story.append(Paragraph("8. Pricing Tiers", h1))
pricing = [
    ["Tier", "Price/mo", "Brands", "Prompts/brand", "Recommender"],
    ["Standard", "$29", "1", "15", "No"],
    ["Pro", "$59", "1", "30", "Yes"],
    ["Studio", "$149", "5", "30", "Yes"],
    ["Agency", "$299", "10", "30", "Yes"],
    ["Enterprise", "Custom", "20+", "Custom", "Yes + SLA"],
]
story.append(table(pricing, [3*cm, 3*cm, 2*cm, 3*cm, 5*cm], first_col_bold=True))

story.append(Paragraph("Refresh rate: daily across all tiers.", small))
story.append(Paragraph("LLM engines tracked: 5 (ChatGPT, Perplexity, Gemini, Claude, Copilot) — bundled, no add-ons.", small))

# ─── 9. Unit Economics ──────────────────────────────────────────────────────
story.append(Paragraph("9. Unit Economics (per brand)", h1))
story.append(Paragraph(
    "Cost savings applied throughout: Claude prompt caching, batch API, Haiku for simple tasks, "
    "shared competitor crawls, lazy brief generation, cached LLM responses, inactive-prompt skip logic.",
    small
))

story.append(Paragraph("9.1 Cost Breakdown — Standard (Dashboard only, no recommender)", h2))
std_cost = [
    ["Item", "$/brand/mo"],
    ["Dashboard LLM cost (15 prompts × 5 engines × daily)", "$5.00"],
    ["Infra (hosting, DB, bandwidth)", "$0.50"],
    ["Subtotal cost", "$5.50"],
    ["Revenue (Standard $29)", "$29.00"],
    ["Margin", "$23.50 (81%)"],
]
story.append(table(std_cost, [11*cm, 3*cm], first_col_bold=True))

story.append(Paragraph("9.2 Cost Breakdown — Pro (Dashboard + Recommender)", h2))
pro_cost = [
    ["Item", "$/brand/mo"],
    ["Dashboard LLM cost (30 prompts × 5 engines × daily)", "$10.00"],
    ["Recommender — Claude API (Sonnet + Opus routed)", "$2.20"],
    ["Recommender — OpenAI embeddings", "$0.05"],
    ["Forum Monitor (Reddit + Quora)", "$0.90"],
    ["GEO Audit Engine", "$0.50"],
    ["Competitor Prompt Mining", "$0.50"],
    ["Other components (Gap, Brief, Discovery, etc.)", "$0.42"],
    ["Infra (hosting, DB, bandwidth)", "$0.50"],
    ["Subtotal cost", "$15.07"],
    ["Revenue (Pro $59)", "$59.00"],
    ["Margin", "$43.93 (74%)"],
]
story.append(table(pro_cost, [11*cm, 3*cm], first_col_bold=True))

story.append(Paragraph("9.3 Tier Summary (per brand)", h2))
unit_econ = [
    ["Tier", "Revenue", "Cost / brand", "Margin / brand", "Margin %"],
    ["Standard (1 brand)", "$29", "$5.50", "$23.50", "81%"],
    ["Pro (1 brand)", "$59", "$15.00", "$44.00", "75%"],
    ["Studio (5 brands)", "$149", "$75.00", "$74.00", "50%"],
    ["Agency (10 brands)", "$299", "$150.00", "$149.00", "50%"],
]
story.append(table(unit_econ, [4.5*cm, 3*cm, 3*cm, 3*cm, 2.5*cm], first_col_bold=True))

story.append(Paragraph(
    "Multi-brand tiers (Studio, Agency) include shared crawl + dedup savings — "
    "per-brand cost drops slightly as competitor scrapes are reused across brands tracking same competitors.",
    small
))

# ─── 10. Locked Decisions ──────────────────────────────────────────────────
story.append(Paragraph("10. Locked Decisions", h1))
locked = [
    ["#", "Decision", "Choice"],
    ["1", "Refresh rate", "Daily"],
    ["2", "Brief format", "Paragraph (~300–500 tokens), not full content"],
    ["3", "Brief volume", "~7 per brand per week"],
    ["4", "Brief generation strategy", "Lazy — generated when user opens opportunity"],
    ["5", "LLM router", "Claude Sonnet 4.6 default; Opus 4.8 for hard briefs only"],
    ["6", "Cost optimization", "Prompt caching, batch API, Haiku for simple tasks"],
    ["7", "Vertical templates", "Blank at V1; customized live for first 5 clients"],
    ["8", "Search-volume API", "Free signals only at V1; DataForSEO at V1.5"],
    ["9", "Multi-tenancy", "account_id + brand_id on all new tables"],
    ["10", "Job orchestration", "BullMQ for V1 (simpler than Temporal at this scale)"],
    ["11", "Onboarding prompt count", "Customer adds 10 manually; engine suggests more"],
    ["12", "GSC connection", "Optional onboarding step; not required"],
]
story.append(table(locked, [1*cm, 7*cm, 8*cm], first_col_bold=True))

story.append(PageBreak())

# ─── 11. Critical Engineering Requirements ─────────────────────────────────
story.append(Paragraph("11. Critical Engineering Requirements", h1))
story.append(Paragraph(
    "Non-negotiable before V1 ships. Each must have a clear owner and test plan.",
    small
))
critical = [
    ["Area", "Requirement"],
    ["Error handling", "Every component degrades gracefully — skip-and-continue, log, no half-broken recs surfaced to user"],
    ["Cost controls", "Hard daily LLM spend cap per account; alert at 80%; circuit breaker at 100%"],
    ["Cold start", "Day-0 customer gets prompt recs immediately from seed topics; no empty Opportunities tab"],
    ["Empty states", "When customer is winning everything, surface monitoring / defensive recs"],
    ["Audit trail", "Log every input per rec (data snapshot, prompt template, model, timestamp). \"How we generated this\" expandable on rec card"],
    ["Confidence scoring", "Each rec carries high / medium / low confidence + reason"],
    ["Conflict resolver", "Detect contradictory recs before surfacing; merge or pick winner"],
    ["Scraper compliance", "Respect robots.txt; rate-limit per domain; identify UA; honor Cloudflare blocks"],
    ["Brand kit ingestion", "Upload (PDF or paste) at onboarding; stored as system prompt per account"],
    ["Bulk actions", "Multi-select + bulk accept/reject on Opportunities"],
    ["Notifications", "Weekly email digest of new recs + lift data"],
    ["Latency budget", "Opportunities tab < 2s load; brief generation async with visible status"],
    ["Data isolation", "Row-level: every query filters by account_id AND brand_id"],
]
story.append(table(critical, [3.5*cm, 12.5*cm], first_col_bold=True))

# ─── 12. Out of Scope (V1) ─────────────────────────────────────────────────
story.append(Paragraph("12. Explicitly Out of Scope for V1", h1))
oos = [
    ["Item", "Tag"],
    ["CMS auto-publish (WordPress, Sanity, Contentful)", "V2"],
    ["Agentic auto-execution", "V2"],
    ["No-code workflow builder", "V2"],
    ["ML ranker (replaces hand-tuned scoring)", "V2"],
    ["YouTube monitoring", "V2"],
    ["Multi-language UI", "V2"],
    ["Mobile UX polish", "V2"],
    ["White-label for agencies", "V1.5"],
    ["Public API access", "V2"],
    ["Approval workflows (agency → client)", "V1.5"],
    ["Free public GEO Audit tool", "V1.5"],
    ["DataForSEO / Ahrefs / SEMrush integration", "V1.5"],
    ["Pre-built vertical templates", "V1.5 (after 5 clients)"],
    ["Brand perception shift recs", "V2"],
    ["Journalist pitch recs", "V2"],
    ["Seasonality + persona + geographic prompt expansion", "V2"],
    ["Real-time trending discovery", "V2"],
]
story.append(table(oos, [13*cm, 2*cm], first_col_bold=True))

# ─── Footer note ────────────────────────────────────────────────────────────
story.append(Spacer(1, 0.4*cm))
story.append(section_rule())
story.append(Spacer(1, 0.2*cm))
story.append(Paragraph(
    "Document version: V1.0 — Internal engineering specification. "
    "Scope and decisions locked. Changes require product sign-off.",
    small
))

doc.build(story)
print(f"PDF generated: {OUTPUT}")
