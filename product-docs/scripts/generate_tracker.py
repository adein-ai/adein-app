"""ClerAEO Feature Tracker - simple 3-column engineering tracker."""

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

OUTPUT = "/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/ClerAEO_Feature_Tracker.xlsx"

wb = Workbook()
ws = wb.active
ws.title = "V1 Feature Tracker"

# ── Styles ──────────────────────────────────────────────────────────────────
TITLE_FONT = Font(name='Arial', size=14, bold=True, color='000000')
HEADER_FONT = Font(name='Arial', size=11, bold=True, color='FFFFFF')
SECTION_FONT = Font(name='Arial', size=11, bold=True, color='000000')
BODY_FONT = Font(name='Arial', size=10, color='000000')

HEADER_FILL = PatternFill('solid', start_color='333333')
SECTION_FILL = PatternFill('solid', start_color='E8E8E8')

THIN = Side(border_style='thin', color='CCCCCC')
CELL_BORDER = Border(top=THIN, bottom=THIN, left=THIN, right=THIN)

CENTER = Alignment(horizontal='center', vertical='center')
LEFT = Alignment(horizontal='left', vertical='center', indent=1)

# ── Data ────────────────────────────────────────────────────────────────────
sections = [
    ("DASHBOARD METRICS (existing — needs methodology update)", [
        "AI Visibility Score (composite formula)",
        "Mentions count",
        "Position calculation (avg when mentioned)",
        "W/W change calculation",
        "LLM Matrix (per-platform breakdown)",
        "Topic Visibility scores",
        "Industry Ranking",
        "Recent Citations display",
        "Competitors panel",
        "Filters (time / platform / topic)",
    ]),
    ("SAMPLING INFRASTRUCTURE", [
        "2-sample daily collection",
        "Rolling 7-day window aggregation",
        "Sample storage with timestamps",
        "Confidence intervals on scores",
        "New-prompt warm-up logic",
    ]),
    ("RECOMMENDATION ENGINE COMPONENTS", [
        "Gap Detector",
        "GEO Audit Engine",
        "Brief Generator (paragraph format)",
        "Freshness Validator",
        "Attribution Tracker",
        "Forum Monitor — Reddit",
        "Forum Monitor — Quora",
        "Prompt Discovery Engine",
        "Competitor Prompt Mining",
        "Semantic Clustering",
        "Intent / Funnel Classifier",
        "Cannibalization Detector",
        "Content Hash Validator",
        "Volume Detection (free-signal stack)",
    ]),
    ("RECOMMENDATION OUTPUTS (12 rec types)", [
        "Content gap rec",
        "On-page rewrite rec",
        "Schema fix rec",
        "Freshness / decay rec",
        "Per-LLM platform-specific rec",
        "Prompt recommendation",
        "Negative prompt rec",
        "Reddit / Quora engage rec",
        "Cannibalization fix rec",
        "Competitor prompt mining rec",
        "Win-adjacent expansion rec",
        "Intent / funnel balance rec",
    ]),
    ("DATA SOURCES & INTEGRATIONS", [
        "Google Autocomplete + PAA scrape",
        "Reddit + Quora scraping pipeline",
        "Google Trends API",
        "Wikipedia pageviews API",
        "GSC integration (optional, customer-connected)",
        "Claude API — Sonnet 4.6 (default)",
        "Claude API — Opus 4.8 (routed, YMYL only)",
        "Claude API — Haiku 4.5 (simple tasks)",
        "OpenAI embeddings (text-embedding-3-small)",
        "Site crawler (reuse existing)",
        "Competitor scraper (reuse existing)",
    ]),
    ("MULTI-TENANCY & ONBOARDING", [
        "account_id + brand_id schema (row isolation)",
        "Brand Kit upload (PDF + paste)",
        "Onboarding flow (seed → candidates → pick 10)",
        "Multi-brand workspace switching",
    ]),
    ("UI SURFACES (recommender outputs)", [
        "Opportunities tab (ranked rec feed)",
        "Articles tab (paragraph briefs)",
        "Site Health tab (per-page audit score)",
        "Issues tab (page-level fix list)",
        "Prompt Research tab (prompt recs)",
        "Tasks tab (accepted recs workflow)",
        "Account-level Lift Dashboard",
    ]),
    ("CRITICAL ENGINEERING REQUIREMENTS", [
        "Error handling / graceful degradation",
        "Daily LLM spend cap per account",
        "Cold start / Day-0 handling",
        "Empty states design",
        "Audit trail per rec",
        "Confidence scoring per rec",
        "Conflict resolver",
        "Scraper compliance (robots.txt + UA + rate limit)",
        "Bulk accept / reject actions",
        "Weekly email digest",
        "Latency budget enforcement (<2s)",
        "Prompt caching (Claude)",
        "Batch API integration (Claude)",
    ]),
]

# ── Title row ───────────────────────────────────────────────────────────────
ws.merge_cells('A1:C1')
ws['A1'] = 'ClerAEO V1 — Feature Tracker'
ws['A1'].font = TITLE_FONT
ws['A1'].alignment = CENTER

ws.merge_cells('A2:C2')
ws['A2'] = 'Engineering progress tracker. Update Started / Completed columns as work progresses.'
ws['A2'].font = Font(name='Arial', size=9, italic=True, color='666666')
ws['A2'].alignment = CENTER

# ── Column headers ──────────────────────────────────────────────────────────
header_row = 4
ws.cell(row=header_row, column=1, value='Feature').font = HEADER_FONT
ws.cell(row=header_row, column=2, value='Started').font = HEADER_FONT
ws.cell(row=header_row, column=3, value='Completed').font = HEADER_FONT

for col in range(1, 4):
    cell = ws.cell(row=header_row, column=col)
    cell.fill = HEADER_FILL
    cell.alignment = CENTER
    cell.border = CELL_BORDER

# ── Data rows ───────────────────────────────────────────────────────────────
current_row = header_row + 1

for section_name, features in sections:
    # Section divider row
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=3)
    cell = ws.cell(row=current_row, column=1, value=section_name)
    cell.font = SECTION_FONT
    cell.fill = SECTION_FILL
    cell.alignment = Alignment(horizontal='left', vertical='center', indent=1)
    cell.border = CELL_BORDER
    # Apply border to all merged cells
    for col in range(1, 4):
        ws.cell(row=current_row, column=col).border = CELL_BORDER
    current_row += 1

    # Feature rows
    for feature in features:
        ws.cell(row=current_row, column=1, value=feature).font = BODY_FONT
        ws.cell(row=current_row, column=1).alignment = LEFT
        ws.cell(row=current_row, column=1).border = CELL_BORDER

        # Started checkbox
        ws.cell(row=current_row, column=2, value='').font = BODY_FONT
        ws.cell(row=current_row, column=2).alignment = CENTER
        ws.cell(row=current_row, column=2).border = CELL_BORDER

        # Completed checkbox
        ws.cell(row=current_row, column=3, value='').font = BODY_FONT
        ws.cell(row=current_row, column=3).alignment = CENTER
        ws.cell(row=current_row, column=3).border = CELL_BORDER

        current_row += 1

# ── Column widths ───────────────────────────────────────────────────────────
ws.column_dimensions['A'].width = 60
ws.column_dimensions['B'].width = 14
ws.column_dimensions['C'].width = 14

# ── Row heights ─────────────────────────────────────────────────────────────
ws.row_dimensions[1].height = 24
ws.row_dimensions[2].height = 18

# ── Freeze header row ───────────────────────────────────────────────────────
ws.freeze_panes = 'A5'

# ── Summary count at bottom ─────────────────────────────────────────────────
summary_row = current_row + 2
ws.cell(row=summary_row, column=1, value='TOTAL FEATURES').font = Font(name='Arial', size=11, bold=True)
ws.cell(row=summary_row, column=1).fill = SECTION_FILL
ws.cell(row=summary_row, column=1).alignment = LEFT
ws.cell(row=summary_row, column=1).border = CELL_BORDER

total_features = sum(len(features) for _, features in sections)
ws.cell(row=summary_row, column=2, value=total_features).font = Font(name='Arial', size=11, bold=True)
ws.cell(row=summary_row, column=2).alignment = CENTER
ws.cell(row=summary_row, column=2).border = CELL_BORDER

# Started count using formula
section_count = len(sections)
data_start = header_row + 1
data_end = current_row - 1
ws.cell(row=summary_row, column=3, value=f'=COUNTA(B{data_start}:B{data_end})-{section_count}').font = Font(name='Arial', size=11, bold=True)
ws.cell(row=summary_row, column=3).alignment = CENTER
ws.cell(row=summary_row, column=3).border = CELL_BORDER

# Add label below for completed count
summary_row2 = summary_row + 1
ws.cell(row=summary_row2, column=1, value='COMPLETED').font = Font(name='Arial', size=11, bold=True)
ws.cell(row=summary_row2, column=1).fill = SECTION_FILL
ws.cell(row=summary_row2, column=1).alignment = LEFT
ws.cell(row=summary_row2, column=1).border = CELL_BORDER

ws.cell(row=summary_row2, column=2, value='').border = CELL_BORDER
ws.cell(row=summary_row2, column=3, value=f'=COUNTA(C{data_start}:C{data_end})-{section_count}').font = Font(name='Arial', size=11, bold=True)
ws.cell(row=summary_row2, column=3).alignment = CENTER
ws.cell(row=summary_row2, column=3).border = CELL_BORDER

# Save
wb.save(OUTPUT)
print(f"Tracker saved: {OUTPUT}")
print(f"Total features: {total_features}")
print(f"Sections: {len(sections)}")
