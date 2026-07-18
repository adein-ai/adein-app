# Otterly.AI — Application Audit & Product Analysis.pdf (text extraction)

Pages: 9


<!-- page 1 -->
Otterly.AI —  Application  Audit  &  Product  Rebuild  Specification  
Prepared  as  a  build-ready  reference.  Scope:  full  functional  and  UX  documentation  of  the  Otterly.AI web  application,  captured  from  a  live  account  (sample  brand  report:  The  Health  Factory,  market:  India).  Product  category:  Generative  Engine  Optimization  (GEO)  /  AI  search  
brand-visibility
 
monitoring.
 
Written
 
so
 
an
 
engineering
 
and
 
design
 
team
 
can
 
reconstruct
 
the
 
platform
 
end
 
to
 
end.
  
1.  Product  Concept  and  Value  Proposition  
Otterly.AI monitors  how  a  brand  appears  inside  AI  answer  engines  (ChatGPT,  Google  AI  Overview,  Google  AI  Mode,  Perplexity,  Microsoft  Copilot,  Google  Gemini,  Claude).  Instead  of  
tracking
 
blue-link
 
rankings,
 
it
 
tracks
 
brand
 
presence
 
inside
 
generated
 
answers:
 
whether
 
the
 
brand
 
is
 
mentioned,
 
its
 
sentiment,
 
its
 
rank
 
among
 
alternatives,
 
and
 
which
 
source
 
URLs
 
the
 
engines
 
cite.
 
It
 
benchmarks
 
the
 
brand
 
against
 
competitors,
 
then
 
provides
 
recommendations
 
and
 
technical
 
GEO
 
audit
 
tooling
 
to
 
improve
 
visibility.
 Core  product  loop:  (1)  define  Search  Prompts  —  the  questions  users  ask  AI;  (2)  run  them  
against
 
multiple
 
engines
 
on
 
a
 
daily
 
schedule;
 
(3)
 
parse
 
each
 
response
 
for
 
brand
 
mentions,
 
sentiment,
 
competitors,
 
and
 
cited
 
URLs;
 
(4)
 
aggregate
 
into
 
a
 
Brand
 
Report
 
of
 
visibility
 
metrics;
 
(5)
 
generate
 
Recommendations;
 
(6)
 
act
 
using
 
GEO
 
Audit
 
Tools
 
and
 
Agents
 
Analytics;
 
(7)
 
export/share
 
via
 
CSV,
 
API,
 
MCP,
 
or
 
a
 
Looker
 
Studio
 
connector.
  
2.  Information  Architecture,  Navigation  and  Route  Map  
The  app  is  a  workspace-scoped  SPA.  All  routes  are  prefixed  with  /ws/{workspaceId}/.  A  
persistent
 
left
 
sidebar
 
has
 
four
 
zones
 
plus
 
a
 
top-level
 
workspace
 
switcher,
 
and
 
a
 
global
 
trial
 
banner
 
(“Your
 
trial
 
ends
 
in
 
N
 
days”
 
+
 
“Start
 
Subscription”).
 Sidebar  zone  A  —  BRAND  REPORT  (per  selected  brand,  has  a  “+”  to  create  a  new  report):  •  Overview  —  /reports/{reportId}  •  Prompts  —  /reports/{reportId}/top-prompts  •  Citations  —  /reports/{reportId}/citations  •  Recommendations  —  /reports/{reportId}/recommendations  •  Agents  analytics  —  /reports/{reportId}/agents-analytics  •  Report  settings  (gear)  —  /reports/{reportId}/edit?tab=0..3  Sidebar  zone  B  —  GENERAL:  •  AI  Prompt  Research  —  /prompts/research  •  Search  Prompts  ->  Prompts  —  /prompts  ;  Tags  —  /prompts/tags  •  GEO  Audit  Tools  ->  Crawlability  Checker  —  /geo-audit/crawlability  ;  Content  Checker  —  
/geo-audit/content
 
;
 
Query
 
fan-out
 
—
 
/geo-audit/query-fanout
 

<!-- page 2 -->
•  Resources  ->  external  links:  Help  center  (help.otterly.ai),  Innovation  (otterly.ai/innovation),  Marketplace  (otterly.ai/marketplace),  Agency  partners  (otterly.ai/agency-partners)  Sidebar  zone  C  —  ADMIN:  •  Workspaces  —  /workspaces  •  Team  Management  —  /team  •  API  Keys  —  /api-keys  •  Billing  —  /billing  (and  /billing#plans)  Global  report  filters  (persist  in  URL  query  params:  country,  startDate,  endDate,  rangePreset):  
Date
 
range,
 
Tags,
 
Engines,
 
Country/market.
 IDs  use  a  ULID-style  format  (example  workspaceId  01KXEHMAQ3020CX9CTGKVNVMKN,  
reportId
 
01KXEK9102DF3Z07DRM7C5TWA6).
  
3.  Core  Data  Model  and  Entities  
Rebuild  the  backend  around  these  entities  and  relationships.  Account  ->  has  many  Workspaces.  Subscription/plan  and  global  quotas  attach  at  the  account  
level.
 Workspace  —  top-level  container.  Holds  quota  allocations  (assigned  prompts,  assigned  GEO  
URL
 
audits)
 
and
 
contains
 
Brand
 
Reports,
 
Search
 
Prompts,
 
Tags,
 
API
 
keys,
 
and
 
members.
 
A
 
workspace
 
has
 
a
 
name
 
and
 
an
 
avatar/initial.
 Brand  Report  (a.k.a.  “Brand”)  —  fields:  reportId,  report  title,  brand  name,  brand-name  variations  
(aliases),
 
brand
 
domain,
 
domain
 
variations,
 
“include
 
all
 
subdomains”
 
flag,
 
advanced
 
settings,
 
market/country,
 
associated
 
competitors,
 
associated
 
search
 
prompts,
 
notification
 
settings.
 
One
 
workspace
 
can
 
have
 
unlimited
 
reports.
 Search  Prompt  —  fields:  prompt  text,  country/market,  tags  (many-to-many),  intent  volume  
(estimated
 
demand),
 
and
 
the
 
set
 
of
 
Brand
 
Reports
 
it
 
is
 
attached
 
to.
 
Prompts
 
are
 
a
 
shared
 
library;
 
the
 
same
 
prompt
 
can
 
feed
 
multiple
 
reports.
 
Usage
 
counts
 
against
 
the
 
plan
 
prompt
 
quota
 
(e.g.
 
15/50).
 Competitor  —  belongs  to  a  Brand  Report:  name,  icon/logo,  editable,  deletable;  can  be  
AI-suggested.
 Tag  —  belongs  to  workspace:  name,  color,  count  of  connected  prompts.  Engine  Run  —  for  each  (prompt  x  engine  x  day):  the  raw  AI  response  text,  timestamp,  detected  
brand
 
mentions,
 
sentiment
 
score,
 
brand-mentioned
 
boolean,
 
domain-cited
 
boolean,
 
competitor
 
detections,
 
and
 
the
 
list
 
of
 
cited
 
source
 
URLs.
 Citation  —  a  cited  URL  extracted  from  a  response:  URL,  page  title,  domain,  domain  category  
(Brand
 
/
 
Social
 
Media
 
/
 
Blogs-Personal
 
Sites
 
/
 
etc.),
 
whether
 
the
 
brand
 
is
 
mentioned
 
on
 
the
 
cited
 
page,
 
competitor
 
mentions,
 
and
 
citation
 
count.
 Recommendation  —  actionable  task  with  impact  score,  status  (Suggested  /  To-Do  /  Archive),  
market,
 
and
 
generated-from-data
 
metadata.
 GEO  Audit  —  Crawlability,  Content,  or  Query  fan-out  run  with  URL/query,  results  payload,  and  
date;
 
counts
 
against
 
monthly
 
GEO
 
URL
 
Audit
 
quota.
 Member  —  user  with  email,  role  (e.g.  Owner),  status  (Active/Invited),  and  workspace  access  
scope.
 

<!-- page 3 -->
API  Key  —  token  for  the  public  API.  MCP  endpoint  shares  similar  auth.   
4.  Feature  Specifications  —  Brand  Report  
 
4.1  Overview  (Dashboard)  Purpose:  single-screen  visibility  summary  for  a  brand  across  engines.  Header:  brand  name  +  
logo,
 
settings
 
gear,
 
and
 
a
 
“Generate
 
Report”
 
export
 
button.
 
Sub-header:
 
“Report
 
based
 
on
 
N
 
prompts.
 
Showing
 
N
 
filtered
 
prompts.”
 
Filter
 
bar:
 
Date
 
range,
 
Tags,
 
Engines,
 
Country.
 Widgets  (each  with  an  info  tooltip):  •  Brand  Coverage  Over  Time  —  time-series  (Brand  Coverage  %)  with  a  “Show:  Me  +  Top  5  
competitors”
 
selector
 
and
 
per-brand
 
legend
 
checkboxes
 
to
 
toggle
 
series.
 •  Your  Brand  Mentions  —  big  total  (sample:  18)  plus  top  competitors  by  mentions  (Slurrp  Farm  
3,
 
Yoga
 
Bar
 
2,
 
The
 
Whole
 
Truth
 
2).
 •  Your  Average  Brand  Position  —  numeric  average  rank  (sample:  1)  plus  competitor  positions  
(Yoga
 
Bar
 
1,
 
True
 
Elements
 
1,
 
The
 
Whole
 
Truth
 
1.5).
 •  Brand  Ranking  table  —  columns:  #,  Name,  Sentiment  (signed  score),  Mentions,  Brand  
Coverage
 
%,
 
Share
 
of
 
voice
 
%.
 
Toggle
 
“More
 
Detected
 
Brands”.
 
Sample
 
rows:
 
1
 
The
 
Health
 
Factory
 
+62
 
/
 
18
 
/
 
31%
 
/
 
69%;
 
2
 
Slurrp
 
Farm
 
+67
 
/
 
3
 
/
 
5%
 
/
 
12%;
 
3
 
Yoga
 
Bar
 
+75
 
/
 
2
 
/
 
3%
 
/
 
8%;
 
4
 
The
 
Whole
 
Truth
 
+100
 
/
 
2
 
/
 
3%
 
/
 
8%;
 
5
 
True
 
Elements
 
N/A
 
/
 
1
 
/
 
2%
 
/
 
4%;
 
then
 
Go
 
Frooty,
 
Protinex,
 
SuperYou,
 
The
 
Bread
 
Company
 
at
 
0.
 •  Top  Prompts  by  Brand  Mentions  —  ranked  list  of  prompts  by  count  of  brand  mentions  (sample  
top
 
prompt
 
“Which
 
zero
 
maida
 
high
 
protein
 
bread
 
is
 
healthiest?”
 
=
 
4).
 •  Brand  Visibility  Index  on  AI  Search  —  2x2  quadrant  scatter:  X  axis  Brand  Coverage  %,  Y  axis  
Likelihood
 
to
 
buy
 
%.
 
Quadrants:
 
Leaders
 
(high/high),
 
Niche
 
(low
 
coverage/high
 
buy),
 
Low
 
Performance
 
(low/low),
 
Low
 
Conversion
 
(high
 
coverage/low
 
buy).
 
Sample:
 
The
 
Health
 
Factory
 
=
 
Leader
 
(30.5%
 
coverage,
 
100%
 
likelihood);
 
Slurrp
 
Farm
 
Niche
 
(5.1%,
 
93%);
 
The
 
Whole
 
Truth
 
Niche
 
(3.4%,
 
89%);
 
Yoga
 
Bar
 
Niche
 
(3.4%,
 
100%);
 
True
 
Elements
 
Niche
 
(1.7%,
 
100%).
 
Also
 
rendered
 
as
 
a
 
table
 
(Brand
 
/
 
classification
 
/
 
Brand
 
Coverage
 
/
 
Likelihood
 
to
 
buy).
 •  Citations  —  top  cited  URLs  with  citation  share  %  and  #  of  citations  (sample  #1  thehealthfactory.in/products/zero-maida-simply-whole-wheat,  6  citations).  •  Domain  Coverage  Over  Time  —  your  domain  coverage  %  (sample  25%)  vs  top-5  competitor  
domains
 
over
 
time.
 •  Domain  Citation  and  Citations  Share  —  your  domain  citation  count  (sample  33)  and  citation  
share
 
(sample
 
6%)
 
vs
 
competitors
 
(mostly
 
0).
 •  My  top  3  cited  URLs  —  quick  list  with  counts.  •  Domain  Citations  table  —  most-cited  domains  overall:  instagram.com 7%/38,  thehealthfactory.in 6%/33,  youtube.com 6%/32,  amazon.in 3%/17,  timesofindia  2%/11,  healthline.com 2%/10,  wellnd.com 2%/9,  bigbasket.com 2%/9,  reddit.com 2%/9,  unboxhealth.in 1%/7.  

<!-- page 4 -->
•  Top  Prompts  by  Website  Citations  —  prompts  driving  the  most  citations  of  the  brand’s  own  
domain.
 Each  card  has  a  “View  full  report”  link  to  its  detail  screen  (Prompts  or  Citations).   
4.2  Prompts  Route  /top-prompts.  Subtitle:  “See  which  AI  prompts  mention  your  brand,  and  which  mention  
your
 
competitors.”
 
Toolbar:
 
layout/column
 
toggle
 
icon,
 
“Search
 
by
 
prompt”
 
box,
 
filter
 
bar,
 
and
 
“Export
 
as
 
CSV”.
 Table  columns  (each  sortable/filterable):  Prompt  |  Brand  coverage  %  |  Brand  Sentiment  (colored  
bar
 
+
 
signed
 
score)
 
|
 
Intent
 
Volume
 
(5-bar
 
strength
 
meter)
 
|
 
Brand
 
mentions
 
|
 
Total
 
brand
 
mentions
 
|
 
Domain
 
citations
 
|
 
Total
 
domain
 
citations
 
|
 
Competitors
 
|
 
Tags.
 
Footer
 
paginates
 
(“Viewing
 
1-15
 
of
 
15”,
 
page
 
size
 
20/page).
 Prompt  drill-down  (right-side  slide-out  drawer  “Prompt  details”)  with  its  own  Date/Engine/Country  
filters,
 
the
 
prompt
 
text,
 
and
 
three
 
tabs:
 •  Overview  tab  —  metrics:  Intent  volume,  My  brand  mentions,  Sentiment,  My  domain  citations,  
Total
 
citations,
 
Competitors;
 
a
 
Competitor
 
ranking
 
table
 
(Brand
 
/
 
Brand
 
coverage
 
/
 
Sentiment
 
/
 
Mentions
 
/
 
Citations,
 
with
 
“You”
 
tag
 
on
 
own
 
brand);
 
Brand
 
coverage
 
over
 
time
 
chart.
 •  Responses  tab  —  “AI  Search  Engines  Responses”:  one  row  per  engine  result  with  engine  
icon,
 
response
 
snippet,
 
Brand
 
Sentiment,
 
Brand
 
Mentioned
 
(Yes/No),
 
Domain
 
Cited
 
(Yes/No),
 
Competitors;
 
an
 
“Export”
 
button.
 
Clicking
 
a
 
row
 
opens
 
the
 
full
 
verbatim
 
AI
 
answer,
 
a
 
timestamp
 
(e.g.
 
“Yesterday”),
 
a
 
“Brand
 
Presence
 
&
 
Sentiment”
 
panel
 
(each
 
detected
 
brand
 
+
 
signed
 
sentiment),
 
and
 
a
 
“Sources”
 
list
 
of
 
every
 
cited
 
URL
 
with
 
favicon
 
and
 
link.
 
(This
 
is
 
the
 
raw
 
evidence
 
layer
 
behind
 
every
 
metric.)
 •  Citations  tab  —  citations  specific  to  that  prompt.   
4.3  Citations  Route  /citations.  Subtitle:  “Explore  the  URLs  that  AI  search  engines  cite  when  answering  your  
tracked
 
prompts.”
 
Toolbar:
 
“Export
 
as
 
CSV”,
 
“Search
 
by
 
domain,
 
url”,
 
filter
 
bar.
 Table  columns:  URL  (page  title  +  link,  expandable  “+”  row  to  show  which  prompts/responses  
cited
 
it)
 
|
 
Brand
 
Mentioned
 
on
 
Cited
 
Page
 
(Yes/No/N/A)
 
|
 
Competitors
 
|
 
Domain
 
|
 
Domain
 
Category
 
(Brand,
 
Social
 
Media,
 
Blogs/Personal
 
Sites,
 
etc.)
 
|
 
Cited
 
(count).
 
Purpose:
 
find
 
third-party
 
pages
 
AI
 
pulls
 
from,
 
whether
 
they
 
mention
 
the
 
brand,
 
and
 
classify
 
source
 
type
 
for
 
PR/outreach/content
 
strategy.
  
4.4  Recommendations  Route  /recommendations.  Subtitle:  “Actionable  steps  to  improve  your  brand  visibility  across  AI  
search
 
engines.”
 
Kanban-style
 
status
 
tabs:
 
Suggested
 
/
 
To-Do
 
/
 
Archive.
 
Controls:
 
Country
 
filter,
 
“Filter”,
 
sort
 
“Impact:
 
High
 
to
 
Low”,
 
and
 
“Search
 
recommendations”.
 
Empty
 
state
 
(new
 
brand):
 
“Your
 
brand
 
analysis
 
is
 
in
 
progress…
 
we
 
observe
 
patterns
 
over
 
time.
 
This
 
process
 
usually
 
takes
 

<!-- page 5 -->
up  to  3  days.”  Recommendations  are  generated  from  accumulated  cross-engine  data  and  have  
an
 
impact
 
ranking;
 
users
 
move
 
items
 
Suggested
 
->
 
To-Do
 
->
 
Archive.
  
4.5  Agents  Analytics  (Early  Access)  Route  /agents-analytics.  Value  prop:  “See  every  AI  agent  that  visits  your  site  and  which  visits  
turn
 
into
 
citations.”
 
Ingests
 
server
 
log
 
files
 
to
 
build
 
a
 
live
 
view
 
of
 
AI
 
crawlers
 
(GPTBot,
 
ClaudeBot,
 
PerplexityBot,
 
and
 
others):
 
which
 
pages
 
they
 
hit,
 
how
 
often,
 
and
 
which
 
they
 
ignore.
 
Differentiator:
 
joins
 
crawler
 
activity
 
with
 
Brand
 
Report
 
data
 
so
 
users
 
see
 
which
 
pages
 
AI
 
actually
 
reads,
 
cites,
 
or
 
skips.
 
Gated
 
behind
 
a
 
“Request
 
Early
 
Access”
 
CTA.
  
4.6  Brand  Report  Settings  (Create  /  Edit)  Route  /reports/{id}/edit  with  four  tabs  (tab=0..3)  plus  a  “Delete”  action.  Create-new  via  the  “+”  
beside
 
BRAND
 
REPORT.
 •  Brand  Details  (tab  0)  —  Report  title;  Brand  name  +  “Add  brand  variation”  (aliases);  “Advanced  
settings”
 
expander;
 
Brand
 
domain;
 
“Include
 
all
 
Subdomains”
 
toggle;
 
“Add
 
domain
 
variation”;
 
Save/Cancel.
 •  Report  prompts  (tab  1)  —  choose  which  Search  Prompts  feed  this  report.  •  Competitors  (tab  2)  —  “Add  competitors  to  benchmark  your  performance”;  “Suggest  
Competitors”
 
(AI)
 
button;
 
managed
 
list
 
with
 
per-row
 
Edit/Delete
 
(sample:
 
Yoga
 
Bar,
 
The
 
Whole
 
Truth,
 
Slurrp
 
Farm,
 
Go
 
Frooty,
 
Protinex,
 
SuperYou,
 
True
 
Elements).
 •  Notifications  (tab  3)  —  toggle  “Get  notified  when  new  recommendations  are  available”.   
5.  Feature  Specifications  —  General  Tools  
 
5.1  AI  Prompt  Research  Route  /prompts/research.  Wizard:  “How  would  you  like  to  get  started?”  with  three  modes  (radio):  •  From  SEO  keywords  —  textarea  for  up  to  20  keywords  (one  per  line),  plus  Language  and  
Country
 
selectors
 
->
 
converts
 
keywords
 
into
 
search
 
prompts.
 •  From  a  specific  URL  —  discover  which  prompts  are  driving  traffic  to  that  URL.  •  Brainstorm  —  generate  new  search  prompts  based  on  the  brand.  Footer:  Cancel  /  Next  step  (multi-step).  Reachable  from  sidebar  and  from  the  Search  Prompts  
screen.
  

<!-- page 6 -->
5.2  Search  Prompts  (Prompt  Library)  Route  /prompts.  Header  shows  quota  usage  (e.g.  15/50).  Actions:  Manage  Tags,  AI  Prompt  
Research,
 
Add
 
Prompts;
 
bulk-select
 
checkboxes
 
per
 
row.
 Columns:  Prompt  |  Tags  |  Brand  Reports  (which  report(s)  the  prompt  is  attached  to,  shown  as  
brand
 
icons)
 
|
 
Country
 
|
 
Intent
 
Volume.
 Tags  sub-page  (/prompts/tags):  “Manage  Tags”  —  columns  Tag  |  Color  |  Prompts  Connected;  
“Create
 
Tag”
 
action;
 
search
 
by
 
tag
 
name.
 
Tags
 
filter/segment
 
prompts
 
and
 
reports.
  
5.3  GEO  Audit  Tools  All  three  share  a  monthly  “GEO  URL  Audits”  quota  (e.g.  0/100  used  this  month)  and  keep  
per-tool
 
run
 
history.
 •  Crawlability  Checker  (/geo-audit/crawlability)  —  enter  a  URL  to  check  whether  the  page  is  
crawlable
 
by
 
AI-search
 
user-agents;
 
identifies
 
issues
 
affecting
 
GEO
 
performance.
 
History:
 
URL
 
/
 
Date.
 •  Content  Checker  (/geo-audit/content)  —  in-depth  assessment  of  a  page’s  structure,  metadata,  
and
 
technical
 
signals.
 
Analyzes
 
Static
 
vs
 
Dynamic
 
Content,
 
Content
 
Analysis,
 
and
 
Structured
 
Data.
 
Includes
 
an
 
“Advanced
 
Audit”
 
option.
 
History
 
columns:
 
URL
 
/
 
Static
 
vs
 
Dynamic
 
/
 
Content
 
Analysis
 
/
 
Structured
 
Data
 
/
 
Date.
 •  Query  fan-out  (/geo-audit/query-fanout)  —  given  one  query/prompt,  generates  the  sub-queries  
an
 
AI
 
engine
 
fans
 
out
 
to,
 
across
 
three
 
selectable
 
analysis
 
modes:
 
Google
 
AI
 
Overview,
 
Google
 
AI
 
Mode,
 
and
 
ChatGPT.
 
History:
 
Query
 
/
 
Queries
 
/
 
Date.
  
6.  Feature  Specifications  —  Admin  
 
6.1  Workspaces  Route  /workspaces.  “Usage  Overview”  meters:  Prompts  (sample  50  total,  15  used,  50  assigned,  
0
 
unassigned)
 
and
 
Geo
 
URL
 
Audits
 
(sample
 
100
 
total,
 
0
 
used,
 
100
 
assigned).
 
Shows
 
workspace
 
count
 
and
 
plan
 
note
 
(“1
 
workspace
 
·
 
Unlimited
 
on
 
your
 
plan”).
 
“Manage
 
workspace
 
allocations”
 
table
 
assigns
 
Prompts
 
and
 
GEO
 
URL
 
Audits
 
per
 
workspace
 
(columns:
 
Workspace
 
/
 
Assigned
 
prompts
 
/
 
Assigned
 
GEO
 
Url
 
Audit).
 
“New
 
Workspace”
 
action.
 
Workspaces
 
contain
 
reports,
 
prompts,
 
and
 
quotas.
  
6.2  Team  Management  Route  /team.  “Manage  members,  roles,  and  access  across  your  workspace.”  Table:  User  |  Email  
|
 
Role
 
(e.g.
 
Owner)
 
|
 
Status
 
(Active/Invited)
 
|
 
Workspaces
 
(access
 
scope).
 
Action:
 
“Invite
 
Team
 
Member”.
 
Role-based
 
access;
 
members
 
scoped
 
to
 
specific
 
workspaces.
  

<!-- page 7 -->
6.3  API  Keys  Route  /api-keys.  “Create  and  manage  API  keys  to  integrate  Otterly  data  into  your  workflows.”  
“Create
 
key”
 
action;
 
empty
 
state
 
until
 
first
 
key.
 
Confirms
 
a
 
public
 
REST
 
API
 
metered
 
by
 
the
 
API
 
request
 
quota.
  
6.4  Billing  Route  /billing.  “Manage  your  plan  and  billing  history.”  Shows  Current  plan,  Subscription,  
Renewal
 
date,
 
Billing
 
cycle,
 
“Manage
 
plan”,
 
and
 
Plan
 
usage
 
meters
 
(Prompts,
 
GEO
 
Audits,
 
API,
 
MCP,
 
Workspaces).
 
Contains
 
the
 
full
 
Plans
 
and
 
Add-ons
 
module
 
(see
 
Section
 
9).
  
7.  Tracking  Pipeline  and  Metric  Definitions  
Data  pipeline  to  replicate:  1.  Scheduler  runs  every  tracked  Search  Prompt  against  every  enabled  engine  on  a  daily  
cadence
 
(“Daily
 
AI
 
visibility
 
tracking”),
 
scoped
 
to
 
the
 
report’s
 
country/market.
 2.  For  each  run,  store  the  full  raw  response  text  +  timestamp  (retained  and  viewable  in  the  
Responses
 
drawer).
 3.  NLP/LLM  parsing  extracts:  brand  mentions  (own  +  variations),  competitor  mentions,  
sentiment
 
per
 
brand,
 
brand
 
rank/position
 
in
 
the
 
answer,
 
and
 
all
 
cited
 
source
 
URLs.
 4.  Citation  enrichment:  for  each  cited  URL,  resolve  domain,  classify  domain  category,  and  check  
whether
 
the
 
brand
 
is
 
mentioned
 
on
 
the
 
destination
 
page.
 5.  Aggregation  into  report-level  metrics  over  the  selected  date  range  and  engine  filter.  Metric  definitions:  •  Brand  Coverage  %  —  share  of  tracked  prompts/responses  in  which  the  brand  appears  (per  
prompt
 
it
 
can
 
be
 
0/25/50/75/100%
 
across
 
the
 
engine
 
set).
 •  Brand  Mentions  —  raw  count  of  times  the  brand  is  named  across  responses.  •  Total  brand  mentions  —  includes  variants/all  detections  vs  “my  brand  mentions”.  •  Average  Brand  Position  —  mean  rank  of  the  brand  where  it  appears  in  answers  (lower  is  
better;
 
1
 
=
 
best).
 •  Share  of  Voice  %  —  brand’s  mentions  as  a  share  of  all  brand  mentions  in  the  set.  •  Sentiment  —  signed  score  (e.g.  -100..+100)  aggregated  from  per-response  sentiment;  N/A  
when
 
not
 
mentioned.
 •  Intent  Volume  —  estimated  search/demand  strength  for  a  prompt  (shown  as  a  5-bar  meter).  •  Domain  Coverage  %  /  Domain  Citation  /  Citation  Share  %  —  analogous  metrics  for  the  brand’s  
website
 
domain
 
being
 
cited.
 •  Likelihood  to  buy  %  —  modeled  purchase-intent  signal  used  as  the  Y  axis  of  the  Visibility  
Index.
  

<!-- page 8 -->
8.  Integrations,  Engines  and  Filters  
Tracked  AI  engines  (Engines  filter):  included  —  ChatGPT,  Google  AI  Overview,  Perplexity,  
Microsoft
 
Copilot;
 
paid
 
add-ons
 
—
 
Google
 
AI
 
Mode,
 
Google
 
Gemini,
 
Claude
 
(Claude
 
also
 
exposes
 
an
 
“API”
 
badge).
 
Filter
 
also
 
has
 
an
 
“All
 
Engines”
 
option.
 Filters  available  across  report  screens:  Date  range  presets  (Month  to  date,  Last  month,  Last  14  
days,
 
Last
 
30
 
days,
 
Last
 
60
 
days,
 
Last
 
90
 
days)
 
plus
 
a
 
custom
 
dual-month
 
calendar;
 
Tags;
 
Engines;
 
Country/market
 
(per-report
 
primary
 
market).
 Outbound  integrations  /  data-out:  CSV  export  (Prompts,  Citations,  per-prompt  Responses;  plus  
Overview
 
“Generate
 
Report”);
 
public
 
REST
 
API
 
(metered:
 
1,000
 
trial
 
/
 
2,000
 
Standard
 
/
 
5,000
 
Premium
 
requests
 
per
 
month);
 
MCP
 
(Model
 
Context
 
Protocol)
 
endpoint
 
(separate
 
quota,
 
same
 
tiers)
 
for
 
AI-assistant/agent
 
access;
 
Google
 
Looker
 
Studio
 
connector
 
(Standard
 
&
 
Premium)
 
for
 
BI
 
dashboards.
 Inbound  data:  Agents  Analytics  ingests  server  log  files  to  track  AI  crawler  bots.   
9.  Pricing,  Plans  and  Quota  Logic  
Billing  toggle:  monthly  /  annual  (annual  saves  15%).  Trial  includes  50  prompts,  100  GEO  audits,  
1,000
 
API,
 
1,000
 
MCP,
 
unlimited
 
workspaces;
 
banner
 
counts
 
down
 
“trial
 
ends
 
in
 
N
 
days”.
 Plan  —  Lite  ($29/mo):  15  tracked  prompts;  1,000  URL  audits/mo;  3  recommendations/week;  1  
workspace;
 
unlimited
 
brand
 
reports;
 
AI
 
prompt
 
research;
 
citation
 
&
 
link
 
analysis;
 
GEO
 
audit;
 
daily
 
AI
 
visibility
 
tracking;
 
unlimited
 
team
 
members.
 
(No
 
Looker/API/MCP.)
 Plan  —  Standard  ($189/mo,  “Most  popular”):  100  tracked  prompts;  5,000  URL  audits/mo;  
unlimited
 
recommendations;
 
unlimited
 
workspaces;
 
unlimited
 
brand
 
reports;
 
Looker
 
Studio
 
connector;
 
2,000
 
API
 
req/mo;
 
2,000
 
MCP
 
req/mo;
 
daily
 
tracking;
 
unlimited
 
team
 
members;
 
add
 
100
 
prompts
 
for
 
$99/mo.
 Plan  —  Premium  ($489/mo):  400  tracked  prompts;  10,000  URL  audits/mo;  unlimited  
recommendations;
 
unlimited
 
workspaces;
 
unlimited
 
brand
 
reports;
 
Looker
 
Studio
 
connector;
 
5,000
 
API
 
req/mo;
 
5,000
 
MCP
 
req/mo;
 
daily
 
tracking;
 
unlimited
 
team
 
members;
 
add
 
100
 
prompts
 
for
 
$99/mo.
 Add-ons:  Extra  Prompts  +100  =  $99/mo  (Standard/Premium/Custom  only);  Google  AI  Mode  =  
$59/mo
 
(selected
 
countries);
 
Google
 
Gemini
 
=
 
$59/mo
 
(selected
 
countries);
 
Claude
 
=
 
$109/mo.
 Agency  Partner  Program:  for  multi-client  users;  requires  a  Standard  or  Premium  subscription  to  
apply;
 
perks
 
activated
 
on
 
approval.
 
Custom
 
plans
 
via
 
“contact
 
us”.
 Quota  logic  to  implement:  prompt  and  GEO-audit  quotas  are  allocated  at  account  level  and  
assignable
 
across
 
workspaces
 
(used/assigned/unassigned).
 
API
 
and
 
MCP
 
metered
 
monthly.
 
Recommendations
 
rate-limited
 
on
 
Lite
 
(3/week).
  
10.  How  Features  Link  Together  (Rebuild  Flow)  
1.  Account  holds  subscription  +  global  quotas;  contains  Workspaces.  

<!-- page 9 -->
2.  Workspace  holds  quota  allocations  and  contains  Brand  Reports,  the  shared  Search  Prompt  
library,
 
Tags,
 
API
 
keys,
 
and
 
Members.
 3.  Create  a  Brand  Report  ->  set  brand  name/domain/variations  ->  add/AI-suggest  Competitors  
->
 
attach
 
Search
 
Prompts
 
(from
 
library
 
or
 
via
 
AI
 
Prompt
 
Research;
 
organize
 
with
 
Tags).
 4.  Scheduler  runs  prompts  x  engines  daily  (scoped  to  report  country)  ->  stores  raw  Responses  
->
 
parser
 
produces
 
mentions/sentiment/position/Citations.
 5.  Aggregated  metrics  render  on  Overview  and  the  Prompts/Citations  tables;  all  filterable  by  
date/engine/tag/country;
 
exportable
 
via
 
CSV/API/MCP/Looker.
 6.  Recommendations  analyze  accumulated  data  into  ranked  tasks  (Suggested  ->  To-Do  ->  
Archive);
 
Notifications
 
alert
 
on
 
new
 
ones.
 7.  Act  on  issues  with  GEO  Audit  Tools  (Crawlability,  Content,  Query  fan-out);  validate  crawler  
behavior
 
with
 
Agents
 
Analytics,
 
which
 
loops
 
back
 
to
 
explain
 
citation
 
outcomes.
 8.  Admin  governs  Workspaces  (allocations),  Team  (roles/access),  API  Keys,  and  Billing  
(plan/add-ons/quotas).
  
11.  UI/UX  and  Component  Notes  
Visual  system:  light  theme;  magenta/pink  primary  (~#E6007E)  for  CTAs,  active  nav,  and  
highlights;
 
otter
 
mascot
 
branding;
 
friendly
 
illustrated
 
empty
 
states.
 
Built
 
on
 
an
 
Ant
 
Design-style
 
component
 
library
 
(tables
 
with
 
sortable/filterable
 
headers,
 
tabs,
 
right-side
 
drawers,
 
toggles,
 
dual-month
 
date
 
picker,
 
tag
 
chips).
 Layout:  fixed  left  sidebar  (collapsible)  +  top  breadcrumb  (e.g.  Brand  Report  /  The  Health  Factory  
/
 
Overview)
 
+
 
account
 
menu;
 
persistent
 
trial/upgrade
 
banner
 
across
 
the
 
top.
 Patterns:  consistent  filter  bar  (date/tags/engine/country)  on  all  report  screens  keeps  context  
stable;
 
heavy
 
use
 
of
 
right-side
 
slide-out
 
drawers
 
for
 
drill-downs
 
(prompt
 
details)
 
to
 
preserve
 
context;
 
“View
 
full
 
report”
 
links
 
connect
 
dashboard
 
cards
 
to
 
detail
 
tables;
 
prominent
 
quota
 
transparency
 
(usage
 
meters,
 
“15/50”,
 
“0/100
 
this
 
month”);
 
conversion
 
nudges
 
via
 
top
 
banner
 
+
 
empty-state
 
CTAs;
 
export
 
available
 
at
 
multiple
 
granularities.
 
Empty
 
states
 
set
 
expectations
 
(e.g.
 
recommendations
 
up
 
to
 
3
 
days).
 Note  on  captured  data:  all  sample  figures  are  from  the  demo  account’s  “The  Health  Factory”  
report
 
(India,
 
Last
 
14
 
days)
 
and
 
are
 
illustrative
 
for
 
structure,
 
not
 
fixed
 
values.
  