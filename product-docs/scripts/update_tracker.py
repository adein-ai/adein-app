import re, json
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

SRC_MD = '/private/tmp/claude-501/-Users-tejsuniverse-Applications-Chrome-Apps-localized/8392888c-6548-4ebb-99da-4aaab44744f9/scratchpad/cleraeo_master_inventory.md'
OLD_XLSX = '/Users/tejsuniverse/Claude Code/ClerAEO/CleraEO V1 Feature Tracker (1).xlsx'
OUT_XLSX = '/Users/tejsuniverse/Claude Code/ClerAEO/docs/ClerAEO_Feature_Tracker.xlsx'

with open('/tmp/old_progress.json') as f:
    old_progress = json.load(f)

# ── Parse master inventory markdown ──
md = open(SRC_MD, encoding='utf-8').read()
lines = md.split('\n')
clusters = []
current = None
for line in lines:
    h2 = re.match(r'^## (.+)', line)
    if h2:
        current = {'title': h2.group(1).strip(), 'rows': []}
        clusters.append(current)
        continue
    if line.startswith('|') and current is not None:
        if '---' in line:
            continue
        cols = [c.strip() for c in line.split('|')[1:-1]]
        if not cols or cols[0] in ('Feature', 'Item'):
            continue
        if len(cols) >= 5:
            current['rows'].append(cols)  # Feature, Description, Status, Why, Cost

def v1_final(status):
    return status == 'V1' or status.startswith('Demoted')

def carry(feature_name):
    key = feature_name.strip().lower()
    if key in old_progress:
        return old_progress[key]['started'], old_progress[key]['completed']
    return False, False

# ── Build workbook ──
wb = openpyxl.load_workbook(OLD_XLSX)
ws_old_name = 'Sheet1'
if ws_old_name in wb.sheetnames:
    del wb[ws_old_name]
ws = wb.create_sheet('Sheet1', 0)

TITLE_FILL = PatternFill('solid', fgColor='DCE0E5')
HEADER_FILL = PatternFill('solid', fgColor='333333')
SECTION_FILL = PatternFill('solid', fgColor='E8E8E8')
WHITE_BOLD = Font(bold=True, size=11, color='FFFFFF')
SUBTITLE_FONT = Font(size=9, color='666666')
TITLE_FONT = Font(bold=True, size=14)
SECTION_FONT = Font(bold=True, size=11)
TOTAL_FONT = Font(bold=True, size=11)

ws.column_dimensions['A'].width = 52
ws.column_dimensions['B'].width = 12
ws.column_dimensions['C'].width = 12
ws.column_dimensions['D'].width = 12
ws.column_dimensions['E'].width = 14
ws.column_dimensions['F'].width = 60

r = 1
ws.cell(r, 1, 'ClerAEO V1 — Feature Tracker (updated 2026-07-10)').font = TITLE_FONT
for c in range(1, 5):
    ws.cell(r, c).fill = TITLE_FILL
ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=4)
r += 1
ws.cell(r, 1, 'Engineering progress tracker. Reflects locked decisions from all 11 cluster deep-dives + DECISION_LOG.md final review + Video/Reel addition. Update Started / Completed as work progresses.').font = SUBTITLE_FONT
ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=4)
r += 1
r += 1  # blank row

header_row = r
headers = ['Feature', 'V1 final', 'Started', 'Completed', 'Status', 'Notes']
for c, h in enumerate(headers, start=1):
    cell = ws.cell(header_row, c, h)
    cell.font = WHITE_BOLD
    cell.fill = HEADER_FILL
r += 1

first_data_row = r
total_v1 = 0
total_completed = 0

for cluster in clusters:
    sec_row = r
    ws.cell(r, 1, cluster['title'].upper())
    ws.cell(r, 1).font = SECTION_FONT
    for c in range(1, 5):
        ws.cell(r, c).fill = SECTION_FILL
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=4)
    r += 1
    for row in cluster['rows']:
        feature, desc, status, why, cost = row[0], row[1], row[2], row[3], row[4]
        is_v1 = v1_final(status)
        started, completed = carry(feature)
        ws.cell(r, 1, feature)
        ws.cell(r, 2, is_v1)
        ws.cell(r, 3, started)
        ws.cell(r, 4, completed)
        ws.cell(r, 5, status)
        ws.cell(r, 6, desc)
        if is_v1:
            total_v1 += 1
        if completed:
            total_completed += 1
        r += 1

last_data_row = r - 1
r += 1

def total_row(label, value_or_formula):
    ws.cell(r, 1, label).font = TOTAL_FONT
    for c in range(1, 5):
        ws.cell(r, c).fill = SECTION_FILL
    ws.cell(r, 3, value_or_formula[0]).font = TOTAL_FONT
    ws.cell(r, 4, value_or_formula[1]).font = TOTAL_FONT

ws.cell(r, 1, 'TOTAL FEATURES (all statuses)').font = TOTAL_FONT
for c in range(1, 5):
    ws.cell(r, c).fill = SECTION_FILL
ws.cell(r, 3, f'=COUNTA(A{first_data_row}:A{last_data_row})-{sum(1 for c in clusters)}').font = TOTAL_FONT
r += 1
ws.cell(r, 1, 'V1 FEATURES (final scope)').font = TOTAL_FONT
for c in range(1, 5):
    ws.cell(r, c).fill = SECTION_FILL
ws.cell(r, 3, f'=COUNTIF(B{first_data_row}:B{last_data_row},TRUE)').font = TOTAL_FONT
r += 1
ws.cell(r, 1, 'COMPLETED').font = TOTAL_FONT
for c in range(1, 5):
    ws.cell(r, c).fill = SECTION_FILL
ws.cell(r, 4, f'=COUNTIF(D{first_data_row}:D{last_data_row},TRUE)').font = TOTAL_FONT

ws.freeze_panes = f'A{header_row + 1}'

wb.save(OUT_XLSX)
print(f'Saved: {OUT_XLSX}')
print(f'Clusters: {len(clusters)}, total rows: {last_data_row - first_data_row + 1}, V1 final: {total_v1}')
