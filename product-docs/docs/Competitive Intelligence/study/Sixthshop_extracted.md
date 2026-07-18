# Sixthshop – Technical Product Specification.pdf (text extraction)

Pages: 16


<!-- page 1 -->
Sixthshop  —  AI  Shopping  Visibility  
Platform:
 
Complete
 
Technical
 
Product
 
Specification
 
Reverse-engineered  functional  and  technical  specification.  This  document  is  detailed  enough  to  
rebuild
 
the
 
entire
 
application.
 
Prepared
 
from
 
the
 
live
 
application
 
at
 
www.sixthshop.com.
 
1.  Product  Overview  
Sixthshop  is  a  SaaS  web  application  that  helps  e-commerce  brands  understand  and  improve  
how
 
their
 
products
 
are
 
represented,
 
ranked,
 
and
 
recommended
 
by
 
AI-driven
 
shopping
 
assistants
 
(ChatGPT
 
Shopping,
 
Google
 
AI
 
Overviews,
 
Perplexity,
 
Claude,
 
Gemini,
 
and
 
Amazon
 
Rufus).
 
The
 
product
 
answers
 
a
 
single
 
core
 
question
 
for
 
a
 
merchant:
 
“When
 
an
 
AI
 
shopping
 
assistant
 
is
 
asked
 
to
 
recommend
 
a
 
product
 
like
 
mine,
 
does
 
it
 
mention
 
me,
 
how
 
prominently,
 
and
 
why
 
or
 
why
 
not?”
 
The  app  is  built  around  two  complementary  tools  that  share  one  account,  one  usage  budget,  
and
 
one
 
dashboard:
 
Tool  A  —  AI  Shopping  Visibility:  The  merchant  submits  one  or  more  product/store  URLs.  The  
system
 
produces
 
a
 
simulated,
 
model-based
 
analysis
 
of
 
how
 
six
 
AI
 
platforms
 
would
 
represent
 
the
 
product,
 
expressed
 
as
 
a
 
0–100
 
AI
 
Readiness
 
/
 
Visibility
 
Score
 
plus
 
a
 
rich
 
multi-tab
 
breakdown
 
(visibility,
 
attributes,
 
sentiment,
 
analysis,
 
keywords,
 
placement,
 
competitors,
 
retailers,
 
and
 
an
 
interactive
 
Prompt
 
Lab).
 
Tool  B  —  Fix  AI  Visibility  Issues:  An  audit/uplift  workflow  that  checks  products,  surfaces  the  
concrete
 
issues
 
hurting
 
visibility,
 
and
 
guides
 
step-by-step
 
structured-data
 
and
 
content
 
fixes,
 
with
 
a
 
sandbox
 
to
 
preview
 
changes
 
and
 
verification
 
runs
 
to
 
confirm
 
improvement.
 
Results  are  explicitly  framed  as  simulated  /  probabilistic  estimates  derived  from  AI  behavior  
modeling
 
rather
 
than
 
live
 
scraping
 
of
 
the
 
AI
 
platforms.
 
The
 
UI
 
repeatedly
 
labels
 
outputs
 
“Simulated
 
Results,”
 
“Modeled
 
Comparison
 
(Estimated),”
 
and
 
“Inclusion
 
likelihoods
 
are
 
probabilistic
 
estimates
 
based
 
on
 
AI
 
behavior
 
modeling
 
—
 
not
 
live
 
platform
 
data.”
 
This
 
is
 
a
 
deliberate
 
product
 
and
 
legal
 
positioning
 
that
 
the
 
rebuild
 
must
 
preserve.
 
2.  Target  Users  &  Value  Proposition  

<!-- page 2 -->
Primary  users  are  e-commerce  brand  owners,  marketers,  and  SEO/AEO/GEO  specialists  —  
especially
 
Shopify
 
merchants.
 
The
 
tagline
 
used
 
in
 
the
 
footer
 
summarizes
 
the
 
positioning:
 
“AI
 
Shopping
 
Visibility
 
for
 
ecommerce
 
brands.
 
See
 
how
 
AI
 
interprets
 
your
 
products
 
and
 
fix
 
what's
 
blocking
 
discovery.”
 
The
 
value
 
proposition
 
is
 
discovery-optimization
 
for
 
the
 
emerging
 
channel
 
of
 
AI-assisted
 
shopping,
 
analogous
 
to
 
classic
 
SEO
 
but
 
oriented
 
toward
 
large
 
language
 
models.
 
Supporting
 
educational
 
content
 
(glossary,
 
guides,
 
and
 
“What
 
is
 
AEO
 
/
 
GEO
 
/
 
Product
 
Data
 
Optimization”
 
pages)
 
is
 
used
 
both
 
to
 
educate
 
users
 
and
 
for
 
the
 
company's
 
own
 
organic
 
search
 
acquisition.
 
3.  High-Level  Architecture  
The  application  is  a  single-page  application  (SPA)  with  a  decoupled  REST  API  backend.  
Frontend:  A  React  application  bundled  with  Vite  (served  as  static  assets,  e.g.  
/assets/index-*.js
,
 
mounted
 
into
 
a
 
<div
 
id="root">
).
 
Client-side
 
routing
 
is
 
handled
 
by
 
a
 
react-router-style
 
router.
 
Animations
 
use
 
Framer
 
Motion.
 
The
 
visual
 
design
 
is
 
a
 
dark,
 
gradient-accented
 
theme
 
(deep
 
navy
 
background,
 
violet/indigo
 
primary
 
accent,
 
amber
 
for
 
scores,
 
green
 
for
 
positive
 
states).
 
No
 
server-side
 
rendering
 
framework
 
(Next.js/Nuxt)
 
is
 
used;
 
SEO
 
for
 
marketing
 
routes
 
is
 
handled
 
via
 
prerendered/static
 
routes
 
and
 
meta
 
tags.
 
Backend:  A  REST  API  under  the  /api  prefix  on  the  same  origin.  Endpoints  are  grouped  by  
domain:
 
auth,
 
audits,
 
uplift
 
(Fix
 
flow),
 
shopping
 
(Visibility
 
flow),
 
shopify
 
(store
 
integration),
 
prompts
 
(Prompt
 
Lab),
 
and
 
user
 
(account/usage/plan).
 
The
 
backend
 
orchestrates
 
calls
 
to
 
an
 
LLM
 
provider
 
(OpenAI
 
is
 
referenced
 
in
 
the
 
client
 
bundle)
 
to
 
generate
 
the
 
analyses,
 
and
 
persists
 
results
 
as
 
JSON
 
blobs
 
keyed
 
to
 
an
 
analysis
 
record.
 
Billing:  Stripe  (the  user  object  carries  stripeCustomerId  and  stripeSubscriptionId ;  
plan
 
tiers
 
gate
 
features
 
and
 
usage).
 
Integrations:  Shopify  store  connection  uses  the  store's  public  product  feed  (explicitly  “No  API  
keys
 
or
 
OAuth
 
required
 
—
 
uses
 
your
 
store's
 
public
 
product
 
feed”).
 
There
 
is
 
also
 
a
 
companion
 
Shopify
 
App
 
listing
 
(apps.shopify.com/sixthshop-ai-product-seo-optimizer).
 
Analytics:  Microsoft  Clarity  (session  analytics;  the  only  runtime  network  traffic  observed  beyond  
the
 
API
 
is
 
POSTs
 
to
 
y.clarity.ms/collect)
 
and
 
Google
 
Analytics
 
(gtag,
 
ID
 
G-ERJGF032FC).
 
4.  Application  Map:  Routes  &  Navigation  
The  SPA  defines  the  following  client  routes.  Marketing/SEO  routes  are  public;  app  routes  
require
 
authentication.
 

<!-- page 3 -->
4.1  Public  /  Marketing  routes  
/  (home/landing),  /pricing ,  /about ,  /contact ,  /privacy ,  /terms ,  /billing-policy ,  
/faq
,
 
/shopify-ai-visibility
.
 
4.2  Content  /  SEO  routes  
Blog:  /blog  and  /blog/:slug .  Resources:  /resources ,  
/resources/ai-shopping-glossary
,
 
/resources/product-visibility-guide
,
 
/resources/tool-comparisons
,
 
/resources/best-ai-visibility-tools
,
 
/resources/best-ai-shopping-visibility-tools
,
 
/resources/best-tools-llm-ai-recommendations
.
 
Educational:
 
/what-is/ai-shopping-visibility
,
 
/what-is/aeo
,
 
/what-is/geo
,
 
/what-is/product-data-optimization
.
 
Platform
 
landing
 
pages:
 
/ai-shopping/chatgpt
,
 
/ai-shopping/google-ai
,
 
/ai-shopping/perplexity
,
 
/ai-shopping/amazon
,
 
/ai-shopping/shopify
.
 
Research:
 
/research
,
 
/research/ai-shopping-visibility-index-shopify-products
,
 
/research/312-percent-ai-shopping-visibility-growth
,
 
/research/best-stocky-alternative-shopify-2026
.
 
4.3  Authentication  routes  
/login ,  /signup ,  /onboarding ,  /forgot-password ,  /reset-password/:token .  
4.4  Authenticated  application  routes  
/dashboard  —  unified  home  for  both  tools.  /shopping  —  list  of  Shopping  Visibility  analyses;  
/shopping/:id
 
—
 
the
 
detailed
 
multi-tab
 
analysis
 
view
 
(e.g.
 
/shopping/38
).
 
/audits/new
,
 
/audits/compare
,
 
/audits/:id
 
—
 
the
 
Fix
 
/
 
uplift
 
flow.
 
/billing
 
—
 
plan
 
&
 
usage.
 
/settings
 
—
 
integrations
 
(Shopify)
 
&
 
account.
 
4.5  Global  navigation  
Authenticated  header  (top  bar)  contains  the  wordmark  logo  (“Sixthshop”)  linking  to  
/dashboard
,
 
and
 
links:
 
Dashboard
,
 
Shopify
 
Connect
 
(→
 
/settings),
 
Billing
,
 
and
 
Log
 
out
.
 
The
 
marketing
 
footer
 
is
 
a
 
four-column
 
layout
 
—
 
Solutions
 
(How
 
it
 
works,
 
Features,
 
Pricing,
 
Shopify
 
AI
 
Visibility),
 
Resources
 
(Blog,
 
Guides,
 
AI
 
Shopping
 
Glossary,
 
Product
 
Visibility
 
Guide,
 
Tool
 
Comparisons,
 
Research,
 
FAQ,
 
Contact),
 
Learn
 
(AI
 
Shopping
 
Visibility,
 
What
 
is
 
AEO,
 
What
 
is
 
GEO,
 
Product
 
Data
 
Optimization),
 
Company
 
(About,
 
Terms
 
of
 
Service,
 
Privacy
 
Policy,
 
Billing
 
Policy)
 
—
 
plus
 
a
 
“By
 
Platform”
 
column
 
(ChatGPT
 
Shopping,
 
Google
 
AI
 
Overviews,
 
Perplexity
 
AI,
 

<!-- page 4 -->
Amazon,  Shopify),  a  contact  email  (ai@sixthshop.com),  and  a  LinkedIn  link  
(linkedin.com/company/sixthshop).
 
5.  Visual  Design  System  (UI)  
Theme:  Dark  mode  only.  Background  is  a  near-black  deep  navy  (#0A0E1A  range).  
Surfaces/cards
 
use
 
a
 
slightly
 
lighter
 
translucent
 
panel
 
with
 
subtle
 
1px
 
borders
 
and
 
rounded
 
corners
 
(~12–16px
 
radius).
 
Primary
 
accent
 
is
 
a
 
violet→indigo
 
gradient
 
used
 
on
 
primary
 
buttons
 
(“New
 
Analysis,”
 
“Analyze
 
Products”)
 
and
 
active
 
states.
 
Score
 
visualizations
 
use
 
amber/orange
 
for
 
mid
 
scores.
 
Positive/success
 
states
 
use
 
green
 
(e.g.
 
the
 
Shopify
 
callout,
 
“Listed,”
 
“Simulated
 
Analysis”
 
badge).
 
Destructive/low
 
states
 
use
 
red
 
(e.g.
 
“50%”
 
low
 
inclusion,
 
trash
 
icon).
 
Typography:  Sans-serif  (Arial/system  stack  in  prod).  Large  bold  page  titles  (~40px,  e.g.  “AI  
Shopping
 
Visibility”),
 
section
 
subtitles
 
in
 
muted
 
gray,
 
and
 
large
 
numeric
 
score
 
displays
 
(~48–64px
 
bold).
 
Key  reusable  components:  circular  progress  “score  ring”  (shows  a  0–100  number  inside  a  
partial
 
arc,
 
colored
 
by
 
band);
 
stat
 
cards
 
(icon
 
+
 
large
 
number
 
+
 
label);
 
segmented
 
toggle
 
(two-option
 
pill
 
switch,
 
e.g.
 
“AI
 
Shopping
 
Visibility”
 
/
 
“Fix
 
AI
 
Visibility
 
Issues”);
 
left
 
sidebar
 
tab
 
rail
 
(icon
 
+
 
label,
 
active
 
state
 
highlighted
 
violet)
 
used
 
on
 
the
 
analysis
 
detail
 
page;
 
data
 
tables
 
with
 
header
 
row
 
+
 
per-row
 
action;
 
badges/pills
 
(e.g.
 
“Custom,”
 
“Simulated
 
Analysis,”
 
“4/10
 
AI,”
 
“Partially
 
Visible”);
 
per-platform
 
result
 
cards;
 
modal/inline
 
panels
 
(New
 
Analysis
 
form);
 
a
 
persistent
 
bottom
 
CTA
 
banner
 
(“Your
 
product
 
isn't
 
fully
 
visible
 
in
 
AI
 
search
 
…”).
 
Icons
 
are
 
a
 
line-icon
 
set
 
(eye,
 
tag,
 
chat
 
bubble,
 
magnifier,
 
chart,
 
map
 
pin,
 
people,
 
bell,
 
gear,
 
printer,
 
trash,
 
arrow).
 
6.  Feature:  Dashboard  (/dashboard)  
The  dashboard  is  the  authenticated  landing  page  and  unifies  both  tools  via  a  segmented  toggle  
at
 
the
 
top:
 
“AI
 
Shopping
 
Visibility”
 
(default,
 
eye
 
icon)
 
and
 
“Fix
 
AI
 
Visibility
 
Issues”
 
(chart
 
icon).
 
Page
 
title
 
“AI
 
Shopping
 
Visibility,”
 
subtitle
 
“See
 
how
 
AI
 
systems
 
interpret
 
and
 
rank
 
your
 
products,”
 
and
 
a
 
top-right
 
“Shopify
 
Connect”
 
gear
 
shortcut
 
(→
 
/settings).
 
6.1  AI  Shopping  Visibility  mode  
Header  row:  section  title  “AI  Shopping  Visibility”  with  an  info  tooltip  icon,  a  “Sort  by:  Date”  
dropdown,
 
and
 
a
 
primary
 
“+
 
New
 
Analysis”
 
button.
 
Three
 
stat
 
cards:
 
Products
 
Tracked
 
(count,
 
cart
 
icon),
 
Avg
 
Visibility
 
Score
 
(score
 
ring
 
+
 
number,
 
e.g.
 
65),
 
AI
 
Platforms
 
(count,
 
e.g.
 
6,
 
magnifier
 
icon).
 
A
 
green
 
promotional
 
banner:
 
“Have
 
a
 
Shopify
 
store?
 
Connect
 
it
 
in
 
Settings
 
to
 
bulk-import
 
your
 
entire
 
catalog
 
and
 
scan
 
every
 
product
 
at
 
once”
 
(→
 
/settings).
 
Below
 
is
 
the
 
list
 
of
 
prior
 
analyses;
 
each
 
row
 
shows
 
a
 
score
 
ring,
 
product
 
name
 
(e.g.
 
palmonas.com),
 
status/type
 

<!-- page 5 -->
badges  (“Custom,”  “Simulated  Analysis,”  “4/10  AI”),  the  product  URL,  a  trash  (delete)  action,  
and
 
an
 
arrow
 
to
 
open
 
the
 
detail
 
view
 
(/shopping/:id).
 
6.2  New  Analysis  form  
Opens  inline  (or  as  a  modal)  titled  “New  AI  Shopping  Visibility  Analysis.”  It  contains  a  single  
multiline
 
textarea
 
labeled
 
“Product
 
URLs
 
—
 
one
 
per
 
line,”
 
with
 
placeholder
 
example
 
URLs
 
(https://mystore.com/products/yoga-mat,
 
etc.)
 
and
 
helper
 
text
 
“Paste
 
one
 
product
 
URL
 
per
 
line
 
(must
 
start
 
with
 
https://).”
 
Submitting
 
triggers
 
the
 
primary
 
“Analyze
 
Products”
 
button.
 
Validation:
 
each
 
line
 
must
 
be
 
a
 
valid
 
https
 
URL.
 
Submission
 
consumes
 
usage
 
budget
 
(see
 
Billing)
 
and
 
creates
 
one
 
analysis
 
record
 
per
 
URL,
 
then
 
the
 
backend
 
runs
 
the
 
LLM
 
analysis
 
pipeline
 
and
 
marks
 
status
 
=
 
complete.
 
6.3  Fix  AI  Visibility  Issues  mode  
Header:  title  “Fix  AI  Visibility  Issues,”  a  “+  New  Check”  button.  Two  stat  cards:  Products  
Checked
 
(count
 
+
 
“N
 
completed,”
 
chart
 
icon)
 
and
 
Runs
 
This
 
Month
 
(usage
 
meter,
 
e.g.
 
“1
 
/
 
10,”
 
with
 
a
 
“View
 
usage
 
details”
 
link,
 
activity
 
icon).
 
A
 
“Visibility
 
Progress”
 
panel
 
that,
 
when
 
empty,
 
shows
 
an
 
empty
 
state
 
(robot
 
illustration)
 
with
 
“No
 
visibility
 
checks
 
yet
 
—
 
Run
 
your
 
first
 
visibility
 
check
 
to
 
see
 
how
 
AI
 
shopping
 
systems
 
view
 
your
 
products”
 
and
 
a
 
“Run
 
Your
 
First
 
Check”
 
button.
 
This
 
mode
 
maps
 
to
 
the
 
audits/uplift
 
backend.
 
7.  Feature:  Shopping  Visibility  Analysis  
Detail
 
(/shopping/:id)
 
This  is  the  richest  screen  in  the  product.  It  is  driven  by  a  single  analysis  record  whose  
resultJson
 
contains
 
eight
 
sections,
 
surfaced
 
through
 
a
 
left
 
sidebar
 
tab
 
rail
 
with
 
nine
 
tabs.
 
7.1  Header  &  hero  
Top  bar:  “←  Back”  link,  a  “Simulated  Results”  warning  pill,  and  a  “Print”  button  (prints  the  report).  
Hero
 
card:
 
the
 
product/domain
 
name
 
(e.g.
 
“palmonas.com”)
 
with
 
a
 
platform
 
badge
 
(“Custom”),
 
the
 
clickable
 
product
 
URL,
 
and
 
on
 
the
 
right
 
a
 
large
 
score
 
ring
 
showing
 
the
 
EST.
 
AI
 
VISIBILITY
 
score
 
(e.g.
 
65)
 
with
 
a
 
qualitative
 
band
 
label
 
(“Partially
 
Visible”).
 
Below
 
the
 
name
 
is
 
a
 
Position
 
Monitoring
 
row:
 
“Get
 
notified
 
when
 
visibility
 
or
 
placement
 
changes”
 
with
 
an
 
“Enable
 
Alerts”
 
button
 
(toggles
 
the
 
analysis's
 
monitoring
 
flag
 
via
 
the
 
monitoring
 
endpoint).
 
7.2  Tab  rail  

<!-- page 6 -->
Nine  tabs,  in  order:  Visibility,  Attributes,  Sentiment,  Analysis,  Keywords,  Placement,  
Competitors,
 
Retailers,
 
Prompt
 
Lab.
 
The
 
available
 
tabs
 
are
 
gated
 
by
 
plan
 
(see
 
plan-features:
 
shoppingTabs
).
 
A
 
persistent
 
bottom
 
conversion
 
banner
 
appears
 
under
 
all
 
tabs:
 
“
🔍
 
Your
 
product
 
isn't
 
fully
 
visible
 
in
 
AI
 
search
 
—
 
Your
 
Visibility
 
Score:
 
65/100
 
(Below
 
Average).
 
See
 
exactly
 
what's
 
hurting
 
your
 
visibility
 
and
 
how
 
to
 
fix
 
it…
 
You'll
 
get:
 
Exact
 
issues
 
hurting
 
visibility;
 
Step
 
by
 
step
 
fixes;
 
Structured
 
data
 
improvements;
 
AI
 
search
 
optimization
 
insights,”
 
with
 
a
 
“Fix
 
My
 
AI
 
Visibility
 
Issues”
 
CTA
 
(cross-sells
 
Tool
 
B).
 
7.3  Tab  1  —  Visibility  (data:  resultJson.shoppingVisibility)  
Shows  the  headline  AI  Readiness  Score  (0–100,  big  number  +  colored  progress  bar)  with  a  
narrative
 
summary,
 
a
 
Confidence
 
label
 
(low/medium/high),
 
an
 
Avg.
 
Inclusion
 
Likelihood
 
percentage,
 
and
 
three
 
intent
 
buckets
 
(
High
 
Intent
 
/
 
Mid
 
Intent
 
/
 
Low
 
Intent
 
as
 
percentages)
 
plus
 
an
 
AI
 
Mention
 
Rate
 
(e.g.
 
“4/10”)
 
and
 
a
 
“Fix
 
My
 
Product”
 
action.
 
Then
 
one
 
card
 
per
 
AI
 
platform
 
(ChatGPT
 
Shopping,
 
Gemini,
 
Perplexity,
 
Claude,
 
Amazon
 
Rufus,
 
Google
 
AI
 
Overviews).
 
Each
 
platform
 
card
 
shows:
 
a
 
visibility
 
band
 
(“Likely
 
Visible”
 
/
 
“Low
 
Visibility”),
 
Inclusion
 
Likelihood
 
(%),
 
Confidence
,
 
Relative
 
Prominence
 
(Low/Moderate/High),
 
an
 
Example
 
AI
 
Response
 
(quoted
 
sample
 
sentence,
 
from
 
field
 
exampleRepresentation
),
 
Key
 
Factors
 
(list,
 
keyFactors
),
 
and
 
Visibility
 
Gaps
 
(“why
 
not
 
visible,”
 
list,
 
whyNotVisible
).
 
Amazon
 
Rufus
 
additionally
 
shows
 
Purchase
 
Intent
 
Fit
 
(%);
 
Google
 
AI
 
Overviews
 
additionally
 
shows
 
Citation
 
Probability
 
(%).
 
Data  mapping  —  shoppingVisibility  =  {  summary:  string,  platforms:  {  
chatgpt|gemini|perplexity|claude|rufus|googleAiOverviews:
 
{
 
confidence:
 
string,
 
inclusionLikelihood:
 
number,
 
relativeProminence:
 
string,
 
keyFactors:
 
string[],
 
whyNotVisible:
 
string[],
 
exampleRepresentation:
 
string,
 
purchaseIntentFit?:
 
number,
 
citationProbability?:
 
number
 
}
 
}
 
}
.
 
7.4  Tab  2  —  Attributes  (data:  
resultJson.identifyAttributes)
 
Product  Attribute  Completeness  score  (%)  with  an  “aiBreakdown”  narrative  (“AI  systems  
interpret
 
X
 
as
 
…”).
 
An
 
Extracted
 
Attributes
 
list:
 
each
 
attribute
 
has
 
a
 
name,
 
value,
 
and
 
a
 
confidence
 
%
 
(e.g.
 
Platform=Custom
 
90%,
 
Product
 
Type=Jewelry
 
95%,
 
Market=Niche
 
85%,
 
Currency=USD
 
100%,
 
Design
 
Style,
 
Target
 
Audience,
 
Product
 
Range,
 
Brand
 
Recognition,
 
SEO
 
Optimization,
 
Integration
 
Ease).
 
A
 
Missing
 
Critical
 
Attributes
 
list
 
(e.g.
 
“Detailed
 
product
 
specifications,”
 
“Customer
 
reviews”).
 
Data  mapping  —  identifyAttributes  =  {  completenessScore:  number,  
aiBreakdown:
 
string,
 
extracted:
 
{
 
name:
 
string,
 
value:
 
string,
 
confidence:
 
number
 
}[],
 
missingCritical:
 
string[]
 
}
.
 

<!-- page 7 -->
7.5  Tab  3  —  Sentiment  (data:  
resultJson.monitorSentiment)
 
Disclaimer:  “Sentiment  reflects  inferred  AI  tone  based  on  product  signals,  not  real  customer  
opinion.”
 
Shows
 
Overall
 
Predicted
 
AI
 
Sentiment
 
(e.g.
 
“Neutral”)
 
with
 
a
 
narrative.
 
Then
 
a
 
card
 
per
 
platform
 
(chatgpt,
 
gemini,
 
perplexity,
 
claude)
 
with:
 
sentiment
 
label,
 
Sentiment
 
Score
 
(/100),
 
Tone
 
(e.g.
 
Informative/Positive/Balanced/Analytical),
 
Highlights
 
(list),
 
Concerns
 
(list),
 
and
 
a
 
Sample
 
AI
 
Response
 
(quoted).
 
Data  mapping  —  monitorSentiment  =  {  overall:  string,  platforms:  {  
chatgpt|gemini|perplexity|claude:
 
{
 
sentiment:
 
string,
 
score:
 
number,
 
tone:
 
string,
 
highlights:
 
string[],
 
concerns:
 
string[],
 
sampleResponse:
 
string
 
}
 
}
 
}
.
 
7.6  Tab  4  —  Analysis  (data:  resultJson.productAnalysis)  
A  Summary  narrative;  Strengths  and  Weaknesses  lists;  an  “AI  assistants  commonly  reference  
sources
 
like…”
 
Citations
 
list,
 
each
 
with
 
a
 
source
 
type
 
(Fashion
 
Blog,
 
Jewelry
 
Review
 
Site,
 
Social
 
Media,
 
Online
 
Forum,
 
Industry
 
Report),
 
a
 
context
 
line,
 
and
 
a
 
sentiment
 
tag
 
(Positive/Neutral);
 
an
 
Entity
 
Strength
 
visualization
 
(uniqueness/differentiation
 
%,
 
plus
 
brand
 
and
 
category
 
sub-scores);
 
and
 
a
 
Related
 
Keywords
 
list
 
(term,
 
relevance
 
%,
 
competition
 
level
 
low/medium/high).
 
Data  mapping  —  productAnalysis  =  {  summary:  string,  strengths:  
string[],
 
weaknesses:
 
string[],
 
keywords:
 
{
 
term:
 
string,
 
relevance:
 
number,
 
competition:
 
'low'|'medium'|'high'
 
}[],
 
citations:
 
{
 
source:
 
string,
 
context:
 
string,
 
sentiment:
 
string
 
}[],
 
entityStrength:
 
{
 
brand:
 
number,
 
category:
 
number,
 
uniqueness:
 
number
 
}
 
}
.
 
7.7  Tab  5  —  Keywords  (data:  
resultJson.keywordIntelligence)
 
High-Impact  Buying  Prompts  table  with  columns:  Prompt  (a  quoted  buyer  query),  intent  level  
(high/mid/low
 
intent),
 
Est.
 
Competition
 
(%),
 
Ranking
 
(a
 
visual),
 
and
 
an
 
Action
 
recommendation
 
per
 
row
 
(e.g.
 
“Enhance
 
SEO
 
for
 
'unique
 
jewelry',”
 
“Highlight
 
exclusivity
 
in
 
marketing”).
 
Below:
 
Content
 
Gaps
 
list
 
and
 
Recommendations
 
list.
 
Data  mapping  —  keywordIntelligence  =  {  prompts:  {  prompt:  string,  
intent:
 
string,
 
competition:
 
number,
 
action:
 
string
 
}[],
 
contentGaps:
 
string[],
 
recommendations:
 
string[]
 
}
.
 

<!-- page 8 -->
7.8  Tab  6  —  Placement  (data:  resultJson.queryVisibility)  
Header  stats:  Queries  Analyzed  (count,  e.g.  5)  and  Visibility  Trend  (e.g.  “Stable”),  plus  a  
narrative
 
insight.
 
Main
 
content
 
is
 
an
 
Inclusion
 
Likelihood
 
by
 
Query
 
&
 
Platform
 
matrix:
 
rows
 
are
 
buyer
 
queries;
 
columns
 
are
 
the
 
four
 
platforms
 
(ChatGPT,
 
Perplexity,
 
Claude,
 
Gemini).
 
Each
 
cell
 
shows
 
an
 
inclusion
 
likelihood
 
%
 
and
 
the
 
top
 
competing
 
entity
 
for
 
that
 
query/platform
 
(e.g.
 
“60%
 
—
 
vs
 
Etsy,”
 
“50%
 
—
 
vs
 
Tiffany
 
&
 
Co.”).
 
Footer
 
disclaimer:
 
“Inclusion
 
likelihoods
 
are
 
probabilistic
 
estimates
 
based
 
on
 
AI
 
behavior
 
modeling
 
—
 
not
 
live
 
platform
 
data.
 
Re-analyze
 
periodically
 
to
 
track
 
changes.”
 
Data  mapping  —  queryVisibility  =  {  insight:  string,  trend?:  string,  
queries:
 
{
 
query:
 
string,
 
chatgpt:
 
{
 
inclusionLikelihood:
 
number,
 
likelyCompetitors:
 
string[]
 
},
 
perplexity:
 
{…},
 
claude:
 
{…},
 
gemini:
 
{…}
 
}[]
 
}
.
 
Each
 
per-platform
 
object
 
contains
 
inclusionLikelihood
 
(number)
 
and
 
likelyCompetitors
 
(string[]).
 
7.9  Tab  7  —  Competitors  (data:  
resultJson.competitiveBenchmark
 
+
 
analysis.competitors)
 
Top  control:  “Manage  Competitors  (max  3)”  with  a  counter  (“0/5  competitors”)  —  the  user  can  
add
 
competitor
 
URLs
 
(plan-gated
 
by
 
maxCompetitors
,
 
free=3).
 
A
 
Modeled
 
Comparison
 
(Estimated)
 
narrative
 
with
 
disclaimer
 
“Competitor
 
insights
 
are
 
inferred
 
from
 
AI
 
visibility
 
models,
 
not
 
real
 
performance
 
data.”
 
Two
 
lists:
 
Your
 
Advantages
 
and
 
Competitor
 
Advantages
.
 
Then
 
a
 
Competitor
 
Breakdown
:
 
one
 
card
 
per
 
competitor
 
(e.g.
 
Etsy,
 
Blue
 
Nile,
 
Tiffany
 
&
 
Co.,
 
Pandora)
 
with
 
the
 
competitor
 
URL,
 
an
 
Inclusion
 
%
 
,
 
Strengths
 
(+
 
list),
 
and
 
Weaknesses
 
(−
 
list).
 
Adding/removing
 
competitors
 
calls
 
the
 
competitors
 
endpoint
 
and
 
re-runs
 
the
 
comparison.
 
Data  mapping  —  competitiveBenchmark  =  {  summary:  string,  
yourAdvantages:
 
string[],
 
competitorAdvantages:
 
string[],
 
competitors:
 
{
 
name:
 
string,
 
url:
 
string,
 
inclusion:
 
number,
 
strengths:
 
string[],
 
weaknesses:
 
string[]
 
}[]
 
}
.
 
The
 
analysis
 
record
 
also
 
stores
 
a
 
top-level
 
competitors
 
array
 
(user-managed
 
list).
 
7.10  Tab  8  —  Retailers  (data:  resultJson.retailerMapping)  
Header  stats:  Coverage  Score  (%),  Carrying  (count  of  retailers  listing  the  product)  and  Gaps  
(count).
 
Disclaimer:
 
“Retailer
 
coverage
 
is
 
detected
 
or
 
inferred
 
from
 
available
 
signals
 
and
 
may
 
not
 
be
 
complete.”
 
A
 
Retailer
 
Coverage
 
list:
 
each
 
retailer
 
(Etsy,
 
Amazon,
 
Blue
 
Nile,
 
Tiffany
 
&
 
Co.,
 
Pandora,
 
Zales)
 
shows
 
its
 
URL,
 
a
 
likelihood
 
%
 
(“80%
 
likely”),
 
and
 
a
 
status
 
badge
 
(
Listed
 
/
 
Not
 
Listed
).
 
Then
 
Coverage
 
Gaps
 
and
 
Recommendations
 
lists.
 

<!-- page 9 -->
Data  mapping  —  retailerMapping  =  {  coverageScore:  number,  retailers:  {  
name:
 
string,
 
url:
 
string,
 
carries:
 
boolean,
 
visibilityLikelihood:
 
number,
 
notes:
 
string
 
}[],
 
gaps:
 
string[],
 
recommendations:
 
string[]
 
}
.
 
7.11  Tab  9  —  Prompt  Lab  (data/API:  /api/prompts*)  
Interactive  tool:  “Test  how  your  product  appears  when  AI  shoppers  ask  specific  questions.  
Confidence
 
is
 
simulated.”
 
The
 
user
 
types
 
a
 
prompt
 
and
 
clicks
 
Add
,
 
or
 
clicks
 
“AI:
 
Suggest
 
prompts
 
for
 
this
 
product”
 
to
 
auto-generate
 
prompt
 
ideas
 
(calls
 
POST
 
/api/prompts/expand
).
 
Each
 
saved
 
prompt
 
can
 
be
 
tested
 
(
POST
 
/api/prompts/:id/test
)
 
to
 
return
 
a
 
simulated
 
confidence/appearance.
 
Prompts
 
are
 
listed
 
via
 
GET
 
/api/prompts?analysisId=:id
,
 
created
 
via
 
POST
 
/api/prompts
,
 
and
 
updated/deleted
 
via
 
/api/prompts/:id
.
 
8.  Feature:  Fix  AI  Visibility  Issues  (Audits  /  
Uplift)
 
This  is  Tool  B.  From  the  dashboard's  Fix  mode  the  user  starts  a  “New  Check.”  Backend  
workflow
 
(from
 
the
 
uplift
 
API):
 
create/open
 
a
 
project
 
for
 
a
 
product,
 
generate
 
baseline
 
prompts
 
and
 
their
 
baseline
 
visibility,
 
apply
 
candidate
 
content/structured-data
 
changes
 
in
 
a
 
sandbox
,
 
confirm
 
a
 
change,
 
verify
 
per-prompt
 
improvement,
 
and
 
produce
 
a
 
report
.
 
The
 
UI
 
surfaces
 
“Products
 
Checked,”
 
a
 
monthly
 
runs
 
meter,
 
and
 
a
 
“Visibility
 
Progress”
 
timeline.
 
This
 
flow
 
shares
 
the
 
account's
 
monthly
 
usage
 
budget
 
with
 
the
 
Shopping
 
analyses
 
(see
 
§11).
 
9.  Feature:  Settings  &  Shopify  Integration  
(/settings)
 
Page  title  “Settings  —  Manage  integrations  and  account  configuration.”  Two  cards:  
Shopify  Integration:  “Connect  your  store  to  import  your  product  catalog.  No  API  keys  or  OAuth  
required
 
—
 
uses
 
your
 
store's
 
public
 
product
 
feed.”
 
Empty
 
state:
 
“No
 
store
 
connected
 
—
 
Connect
 
your
 
Shopify
 
store
 
to
 
bulk-import
 
products
 
and
 
run
 
AI
 
visibility
 
checks
 
across
 
your
 
catalog,”
 
with
 
a
 
“Connect
 
Shopify
 
Store”
 
button.
 
Connecting
 
stores
 
a
 
store
 
record
 
and
 
enables
 
bulk
 
import.
 
Because
 
it
 
uses
 
the
 
public
 
product
 
feed
 
(typically
 
/products.json
 
on
 
a
 
Shopify
 
domain),
 
the
 
connect
 
flow
 
only
 
needs
 
the
 
store
 
URL.
 
Store
 
slots
 
are
 
plan-limited
 
(free
 
=
 
1,
 
via
 
storeSlotsLimit
).
 

<!-- page 10 -->
Account:  shows  Email  and  Plan  (badge,  e.g.  “Free”).  
9.1  Shopify  API  endpoints  
GET  /api/shopify/stores  (list  connected  stores);  GET  /api/shopify/stores/:id ;  
GET
 
/api/shopify/products?storeUrl=<encoded>
 
(fetch
 
catalog
 
from
 
public
 
feed);
 
POST
 
/api/shopify/bulk-fix
 
(run
 
visibility
 
fixes
 
across
 
the
 
imported
 
catalog).
 
10.  Feature:  Billing  &  Plans  (/billing)  
Page  title  “Billing  &  Plan  —  Manage  your  subscription  and  view  usage.”  A  Current  Plan  card  
shows
 
the
 
plan
 
name
 
(e.g.
 
“Free”),
 
price
 
(“$0/mo”),
 
and
 
entitlement
 
text
 
(“Up
 
to
 
10
 
analyses
 
per
 
30-day
 
period
 
across
 
all
 
AI
 
tools”),
 
plus
 
a
 
“View
 
All
 
Plans
 
→”
 
button
 
(→
 
/pricing).
 
Paid
 
plans
 
are
 
managed
 
through
 
Stripe
 
(Checkout
 
for
 
upgrade;
 
the
 
user
 
record
 
stores
 
stripeCustomerId
 
and
 
stripeSubscriptionId
).
 
The
 
billing
 
policy
 
is
 
documented
 
at
 
/billing-policy
.
 
11.  Usage,  Credits  &  Plan  Gating  
Usage  is  metered  on  a  rolling  30-day  window  and  shared  across  both  tools.  The  usage  model  
(
GET
 
/api/user/usage
)
 
returns:
 
{
 
plan,
 
monthlyAudits,
 
monthlyShoppingAnalyses,
 
totalMonthlyUsage,
 
limit,
 
isOverLimit,
 
remaining,
 
periodStart,
 
resetsAt
 
}
 
—
 
e.g.
 
free
 
plan
 
limit=10,
 
remaining
 
decremented
 
per
 
run,
 
resetting
 
30
 
days
 
after
 
periodStart.
 
When
 
isOverLimit
 
is
 
true
 
the
 
app
 
blocks
 
new
 
runs
 
and
 
prompts
 
an
 
upgrade.
 
Feature  gating  ( GET  /api/user/plan-features )  returns  which  shopping  tabs  are  
available,
 
the
 
competitor
 
cap,
 
and
 
boolean
 
feature
 
flags:
 
{
 
plan,
 
actualPlan,
 
features:
 
{
 
shoppingTabs:
 
[...9
 
tab
 
ids...],
 
maxCompetitors:
 
3,
 
emailAlerts:
 
true,
 
compareAudits:
 
true
 
},
 
trial:
 
{
 
onTrial,
 
daysLeft,
 
trialEndsAt
 
},
 
productSlotsLimit:
 
10,
 
storeSlotsLimit:
 
1
 
}
.
 
Tab
 
ids
 
used:
 
visibility,
 
attributes,
 
sentiment,
 
analysis,
 
keywords,
 
placement,
 
competitors,
 
retailers,
 
promptlab
.
 
Trial
 
status
 
is
 
also
 
exposed
 
via
 
GET
 
/api/user/trial
 
and
 
can
 
be
 
started
 
via
 
POST
 
/api/user/trial
.
 
12.  Complete  REST  API  Reference  

<!-- page 11 -->
All  endpoints  are  same-origin  under  /api .  Authentication  is  cookie/session  based  (a  signup  
requires
 
email
 
verification
 
—
 
the
 
user
 
record
 
carries
 
emailVerified
).
 
Below
 
is
 
the
 
full
 
endpoint
 
surface
 
extracted
 
from
 
the
 
client,
 
grouped
 
by
 
domain.
 
12.1  Auth  
POST  /api/auth/signup  —  create  account  (do  NOT  auto-create  accounts  on  a  user's  
behalf
 
in
 
the
 
rebuild;
 
require
 
the
 
user
 
to
 
register).
 
POST
 
/api/auth/login
 
—
 
session
 
login.
 
POST
 
/api/auth/logout
.
 
GET
 
/api/auth/me
 
—
 
current
 
user.
 
POST
 
/api/auth/resend-verification
 
—
 
resend
 
email
 
verification.
 
(Forgot/reset
 
password
 
are
 
handled
 
via
 
the
 
/forgot-password
 
and
 
/reset-password/:token
 
routes
 
and
 
their
 
corresponding
 
auth
 
calls.)
 
12.2  User  /  Account  
GET  /api/user/usage ;  GET  /api/user/plan-features ;  GET  /api/user/trial  
and
 
POST
 
/api/user/trial
.
 
12.3  Shopping  Visibility  (Tool  A)  
GET  /api/shopping/analyses/:id  —  fetch  a  full  analysis  (returns  {  analysis:  {...}  }).  
POST
 
/api/shopping/analyses/:id/monitoring
 
—
 
enable/disable
 
position
 
monitoring
 
&
 
alerts.
 
POST
 
/api/shopping/analyses/:id/competitors
 
—
 
add/update
 
competitors
 
and
 
re-benchmark.
 
POST
 
/api/shopping/analyses/:id/fix-product
 
—
 
kick
 
off
 
the
 
fix
 
flow
 
for
 
this
 
product.
 
(Creation
 
of
 
new
 
analyses
 
is
 
done
 
via
 
the
 
audits/analysis
 
creation
 
path
 
from
 
the
 
New
 
Analysis
 
form;
 
the
 
list
 
is
 
rendered
 
on
 
/dashboard
 
and
 
/shopping.)
 
12.4  Prompt  Lab  
GET  /api/prompts?analysisId=:id ;  POST  /api/prompts  (create);  POST  
/api/prompts/:id/test
 
(simulate
 
an
 
AI
 
answer
 
/
 
confidence);
 
POST
 
/api/prompts/expand
 
(AI-suggest
 
prompts);
 
PATCH/PUT/DELETE
 
/api/prompts/:id
.
 
12.5  Audits  &  Uplift  (Tool  B  —  Fix  flow)  
GET/POST  /api/audits  (list/create  checks);  GET  /api/audits/:id .  Uplift  project  
sub-API:
 
GET
 
/api/uplift/projects/:id
;
 
GET
 
/api/uplift/projects/:id/prompts
;
 
POST
 
/api/uplift/projects/:id/prompts/:promptId/baseline
 
(compute
 
baseline
 
visibility
 
for
 
a
 
prompt);
 
POST
 
/api/uplift/projects/:id/sandbox
 
(apply
 
candidate
 

<!-- page 12 -->
changes  in  a  sandbox);  POST  /api/uplift/projects/:id/confirm-change ;  POST  
/api/uplift/projects/:id/prompts/:promptId/verify
 
(verify
 
uplift
 
after
 
change);
 
GET
 
/api/uplift/projects/:id/report
.
 
12.6  Shopify  
GET  /api/shopify/stores ;  GET  /api/shopify/stores/:id ;  GET  
/api/shopify/products?storeUrl=<encoded>
;
 
POST
 
/api/shopify/bulk-fix
.
 
13.  Data  Models  (verified  from  live  API  
responses)
 
13.1  User  
User  =  {  id:  number,  email:  string,  credits:  number,  plan:  
'free'|string,
 
emailVerified:
 
boolean,
 
stripeCustomerId:
 
string|null,
 
stripeSubscriptionId:
 
string|null,
 
trialEndsAt:
 
string|null,
 
productSlots:
 
number,
 
emailRemindersEnabled:
 
boolean
 
}
.
 
Observed
 
example:
 
id
 
177,
 
plan
 
"free",
 
credits
 
10,
 
productSlots
 
10,
 
emailVerified
 
false.
 
"credits"
 
and
 
"productSlots"
 
both
 
track
 
how
 
many
 
products
 
the
 
account
 
may
 
analyze.
 
13.2  ShoppingAnalysis  (core  entity)  
ShoppingAnalysis  =  {  id:  number,  userId:  number,  productUrl:  string,  
productName:
 
string,
 
platform:
 
string,
 
status:
 
'pending'|'complete'|...,
 
score:
 
number,
 
mentionRate:
 
number,
 
competitors:
 
Competitor[],
 
monitoring:
 
boolean,
 
lastPositions:
 
object|null,
 
lastMonitoredAt:
 
string|null,
 
createdAt:
 
string,
 
resultJson:
 
ResultJson
 
}
.
 
platform
 
classifies
 
the
 
store
 
type
 
(e.g.
 
"custom"
 
for
 
a
 
non-Shopify
 
site).
 
score
 
is
 
the
 
0–100
 
visibility
 
score;
 
mentionRate
 
is
 
the
 
"N/10"
 
mention
 
metric.
 
monitoring
,
 
lastPositions
,
 
and
 
lastMonitoredAt
 
power
 
the
 
Position
 
Monitoring
 
/
 
alerts
 
feature.
 
13.3  ResultJson  (the  analysis  payload  —  8  sections)  
The  LLM-generated  analysis  is  stored  as  a  single  JSON  object  with  these  top-level  keys,  each  
rendering
 
one
 
or
 
more
 
UI
 
tabs:
 
productAnalysis,
 
queryVisibility,
 
retailerMapping,
 
monitorSentiment,
 
identifyAttributes,
 

<!-- page 13 -->
shoppingVisibility,  keywordIntelligence,  competitiveBenchmark .  Each  
section's
 
exact
 
schema
 
is
 
given
 
in
 
§7.3–7.10.
 
Note
 
the
 
naming:
 
internal
 
section
 
names
 
(e.g.
 
"identifyAttributes,"
 
"monitorSentiment,"
 
"queryVisibility")
 
appear
 
to
 
correspond
 
to
 
the
 
discrete
 
LLM
 
tasks/prompts
 
that
 
produce
 
them,
 
suggesting
 
the
 
pipeline
 
runs
 
one
 
structured-output
 
call
 
per
 
capability.
 
13.4  Usage  
Usage  =  {  plan:  string,  monthlyAudits:  number,  
monthlyShoppingAnalyses:
 
number,
 
totalMonthlyUsage:
 
number,
 
limit:
 
number,
 
isOverLimit:
 
boolean,
 
remaining:
 
number,
 
periodStart:
 
ISOstring,
 
resetsAt:
 
ISOstring
 
}
.
 
13.5  PlanFeatures  
PlanFeatures  =  {  plan,  actualPlan,  features:  {  shoppingTabs:  
string[],
 
maxCompetitors:
 
number,
 
emailAlerts:
 
boolean,
 
compareAudits:
 
boolean
 
},
 
trial:
 
{
 
onTrial:
 
boolean,
 
daysLeft:
 
number,
 
trialEndsAt:
 
string|null
 
},
 
productSlotsLimit:
 
number,
 
storeSlotsLimit:
 
number
 
}
.
 
13.6  Related  entities  
Store  (Shopify):  {  id,  userId,  storeUrl,  name,  productCount,  connectedAt,  ...  }  imported  from  the  
public
 
product
 
feed.
 
Prompt
 
(Prompt
 
Lab):
 
{
 
id,
 
analysisId,
 
text,
 
intent,
 
lastTestedConfidence,
 
...
 
}.
 
Competitor
:
 
{
 
name,
 
url,
 
inclusion,
 
strengths[],
 
weaknesses[]
 
}.
 
Audit
 
/
 
UpliftProject
:
 
{
 
id,
 
userId,
 
productUrl,
 
status,
 
baselineScore,
 
prompts[],
 
changes[],
 
report
 
}
 
for
 
Tool
 
B.
 
14.  Core  Workflows  
14.1  Onboarding  &  auth  
Sign  up  →  email  verification  (emailVerified  flag)  →  onboarding  (/onboarding)  →  dashboard.  
Password
 
reset
 
via
 
forgot/reset
 
routes.
 
(Security
 
note
 
for
 
the
 
rebuild:
 
account
 
creation
 
and
 
password
 
entry
 
must
 
always
 
be
 
performed
 
by
 
the
 
end
 
user
 
themselves;
 
never
 
automate
 
credential
 
creation.)
 
14.2  Run  a  Shopping  Visibility  analysis  

<!-- page 14 -->
User  clicks  New  Analysis  →  pastes  one  or  more  https  product  URLs  →  “Analyze  Products.”  
Frontend
 
validates
 
URLs
 
and
 
checks
 
remaining
 
usage.
 
Backend:
 
(1)
 
create
 
an
 
analysis
 
record
 
per
 
URL
 
with
 
status
 
"pending";
 
(2)
 
fetch/scrape
 
the
 
product
 
page(s)
 
for
 
signals;
 
(3)
 
run
 
the
 
LLM
 
pipeline
 
(8
 
structured
 
tasks
 
producing
 
the
 
ResultJson
 
sections);
 
(4)
 
compute
 
score
 
&
 
mentionRate;
 
(5)
 
set
 
status
 
"complete."
 
User
 
is
 
taken
 
to
 
/shopping/:id
 
to
 
explore
 
the
 
nine
 
tabs.
 
Usage
 
counter
 
decrements.
 
14.3  Monitoring  &  alerts  
On  a  completed  analysis  the  user  clicks  “Enable  Alerts”  →  sets  monitoring=true.  A  scheduled  
job
 
periodically
 
re-evaluates
 
and
 
stores
 
lastPositions/lastMonitoredAt;
 
when
 
visibility
 
or
 
placement
 
changes,
 
an
 
email
 
alert
 
is
 
sent
 
(emailAlerts
 
feature;
 
emailRemindersEnabled
 
on
 
the
 
user).
 
14.4  Competitors  &  Prompt  Lab  
User  adds  up  to  maxCompetitors  competitor  URLs  on  the  Competitors  tab  →  re-benchmark.  In  
Prompt
 
Lab
 
the
 
user
 
adds
 
or
 
AI-generates
 
buyer
 
prompts
 
and
 
tests
 
how
 
the
 
product
 
would
 
appear,
 
returning
 
simulated
 
confidence.
 
14.5  Fix  flow  (uplift)  
New  Check  →  create  uplift  project  →  generate  prompts  &  baselines  →  sandbox  candidate  
structured-data/content
 
changes
 
→
 
confirm
 
change
 
→
 
verify
 
per-prompt
 
uplift
 
→
 
generate
 
report.
 
Progress
 
shown
 
on
 
the
 
dashboard's
 
Fix
 
mode.
 
14.6  Shopify  bulk  path  
Connect  store  (public  feed)  in  Settings  →  import  catalog  (GET  products?storeUrl=)  →  run  
analyses/fixes
 
across
 
many
 
products
 
at
 
once
 
(bulk-fix),
 
rather
 
than
 
pasting
 
URLs
 
one
 
at
 
a
 
time.
 
15.  How  the  Features  Relate  (System  
Cohesion)
 
The  account  is  the  hub.  One  User  has  a  plan  that  determines  a  shared  monthly  usage  limit ,  
which
 
shoppingTabs
 
are
 
unlocked,
 
the
 
competitor
 
cap,
 
and
 
product/store
 
slots
.
 
Both
 
tools
 
(Shopping
 
Visibility
 
and
 
Fix
 
Issues)
 
draw
 
from
 
the
 
same
 
usage
 
budget,
 
so
 
the
 
dashboard's
 
two
 
modes
 
are
 
two
 
faces
 
of
 
one
 
metered
 
resource.
 
A
 
ShoppingAnalysis
 
is
 
the
 
central
 
artifact:
 
its
 
single
 
resultJson
 
feeds
 
all
 
nine
 
analysis
 
tabs,
 
its
 
score/mentionRate
 
feed
 
the
 
dashboard
 
stat
 

<!-- page 15 -->
cards  and  list  badges,  its  monitoring  flag  feeds  alerts,  its  competitors  array  feeds  the  
Competitors
 
tab,
 
and
 
its
 
"Fix
 
My
 
Product"
 
CTA
 
hands
 
off
 
to
 
the
 
Fix/uplift
 
project
 
that
 
then
 
verifies
 
improvement
 
against
 
the
 
same
 
prompts.
 
Shopify
 
connection
 
is
 
an
 
accelerator
 
that
 
mass-produces
 
analyses
 
from
 
a
 
catalog.
 
Billing/Stripe
 
raises
 
the
 
limits
 
and
 
unlocks
 
tabs.
 
The
 
marketing/SEO
 
content
 
tree
 
exists
 
to
 
acquire
 
users
 
into
 
this
 
loop
 
and
 
to
 
reinforce
 
the
 
AEO/GEO
 
vocabulary
 
the
 
product
 
sells.
 
16.  Technology  Stack  &  Implementation  
Notes
 
Frontend:  React  +  Vite  (single  bundle  ~580KB,  mounted  at  #root).  React  Router  for  routing.  
Framer
 
Motion
 
for
 
animation.
 
A
 
utility-first
 
styling
 
approach
 
(dark
 
theme,
 
gradient
 
accents)
 
consistent
 
with
 
Tailwind-style
 
class
 
usage.
 
State
 
is
 
fetched
 
from
 
the
 
REST
 
API
 
with
 
credentials
 
(cookies).
 
Backend:  A  REST  service  under  /api  (Node/Express-style).  Session/cookie  auth  with  email  
verification.
 
Persists
 
analyses
 
as
 
JSONB.
 
Orchestrates
 
an
 
LLM
 
provider
 
(OpenAI
 
referenced
 
in
 
the
 
bundle)
 
to
 
produce
 
the
 
eight
 
structured
 
analysis
 
sections
 
—
 
most
 
robustly
 
implemented
 
as
 
separate
 
structured-output
 
(JSON
 
schema)
 
calls
 
per
 
capability,
 
then
 
merged
 
into
 
resultJson.
 
A
 
scheduler
 
drives
 
monitoring
 
re-checks
 
and
 
email
 
alerts.
 
Third-party  services:  Stripe  (billing/subscriptions),  Shopify  (public  product  feed  ingestion  +  a  
published
 
Shopify
 
app
 
"sixthshop-ai-product-seo-optimizer"),
 
Microsoft
 
Clarity
 
(uoekm0kekj)
 
and
 
Google
 
Analytics
 
(G-ERJGF032FC)
 
for
 
analytics,
 
and
 
an
 
email
 
provider
 
for
 
verification/alerts.
 
Important  product  framing  to  replicate:  Outputs  are  simulated/probabilistic  model  estimates,  
not
 
scrapes
 
of
 
the
 
live
 
AI
 
platforms.
 
Every
 
estimate-bearing
 
surface
 
carries
 
an
 
explicit
 
disclaimer.
 
The
 
six
 
modeled
 
platforms
 
are
 
ChatGPT
 
Shopping,
 
Gemini,
 
Perplexity,
 
Claude,
 
Amazon
 
Rufus,
 
and
 
Google
 
AI
 
Overviews
 
(some
 
tabs
 
model
 
only
 
the
 
first
 
four/five).
 
Amazon
 
Rufus
 
adds
 
Purchase-Intent-Fit;
 
Google
 
AI
 
Overviews
 
adds
 
Citation-Probability.
 
17.  Rebuild  Checklist  
To  recreate  the  application:  (1)  Scaffold  a  React+Vite  SPA  with  the  route  map  in  §4  and  the  
design
 
system
 
in
 
§5.
 
(2)
 
Build
 
the
 
REST
 
API
 
in
 
§12
 
with
 
the
 
data
 
models
 
in
 
§13.
 
(3)
 
Implement
 
auth
 
(signup
 
+
 
email
 
verification
 
+
 
login/logout
 
+
 
password
 
reset)
 
and
 
session
 
middleware.
 
(4)
 
Implement
 
the
 
LLM
 
analysis
 
pipeline
 
producing
 
the
 
eight
 
resultJson
 
sections
 
with
 
the
 
exact
 
schemas
 
in
 
§7/§13.
 
(5)
 
Build
 
the
 
dashboard
 
(two-mode
 
toggle,
 
stat
 
cards,
 
New
 
Analysis
 
form,
 
analyses
 
list).
 
(6)
 
Build
 
the
 
nine-tab
 
analysis
 
detail
 
view
 
rendering
 
each
 
resultJson
 
section
 
as
 
specified,
 
plus
 
the
 
score
 
ring,
 
monitoring
 
toggle,
 
print,
 
and
 
the
 
cross-sell
 
banner.
 
(7)
 
Build
 
the
 

<!-- page 16 -->
Prompt  Lab  (CRUD  +  expand  +  test).  (8)  Build  the  Fix/uplift  flow  (project  →  baseline  →  sandbox  
→
 
confirm
 
→
 
verify
 
→
 
report).
 
(9)
 
Build
 
Settings
 
(Shopify
 
public-feed
 
connect)
 
and
 
Billing
 
(Stripe
 
+
 
usage/plan
 
gating
 
per
 
§11).
 
(10)
 
Wire
 
analytics
 
(Clarity
 
+
 
GA)
 
and
 
email
 
alerts
 
for
 
monitoring.
 
(11)
 
Add
 
the
 
marketing/SEO
 
content
 
tree
 
for
 
acquisition.
 
Preserve
 
the
 
"simulated
 
estimate"
 
disclaimers
 
throughout.
 
—  End  of  specification.  Source:  live  inspection  of  www.sixthshop.com  (routes,  UI,  API  surface,  
and
 
verified
 
live
 
API
 
response
 
schemas).
 
 