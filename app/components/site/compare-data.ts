export interface CompareRow {
  capability: string;
  us: string;
  them: string;
  edge: "us" | "them" | "tie";
}

export interface ComparePage {
  slug: string;
  competitor: string;
  title: string;
  /** <=60 chars. */
  metaTitle: string;
  /** <=155 chars. */
  metaDescription: string;
  /** 40-80 word direct answer to "which should I choose" — rendered first, the block an answer engine lifts. */
  verdict: string;
  /** One paragraph of fair framing of the competitor's real position in the market. */
  positioning: string;
  rows: CompareRow[];
  /** When the competitor is genuinely the better choice. */
  chooseThem: string[];
  /** When ClerAEO AI is. */
  chooseUs: string[];
  faqs: Array<{ q: string; a: string }>;
}

export const COMPARE_PAGES: ComparePage[] = [
  {
    slug: "cleraeo-vs-profound",
    competitor: "Profound",
    title: "ClerAEO AI vs Profound",
    metaTitle: "ClerAEO AI vs Profound: which AI visibility tool?",
    metaDescription:
      "An honest comparison of Profound’s published tiers, engine coverage and enterprise depth against ClerAEO AI’s 28-day fix-and-measure loop.",
    verdict:
      "Choose Profound if you need enterprise depth, published tiers you can buy without a sales call, and a vendor with an existing customer base behind it. Choose ClerAEO AI if your problem is that nobody in your company can say whether last quarter’s work moved anything — every recommendation opens a 28-day window and closes with a measured verdict, including no change. Profound queries more engines than we do today.",
    positioning:
      "Profound is one of the most established platforms in this category and the one that has pushed hardest at the enterprise end of it. Published pricing (verified July 2026) runs from $99/mo for a Starter tier limited to ChatGPT, 50 prompts and one seat, through $399/mo for Growth with three engines, 100 prompts and three seats, to quoted enterprise deployments where the platform’s real capability lives. Around the product sits a large resource hub, its own research index and the Zero Click conference — an investment in the category itself that no one else in this comparison has matched, and that we have not attempted. If your evaluation is weighted toward depth, proof and the confidence of buying from the most visible vendor in the space, Profound is the correct answer and we will say so on a call.",
    rows: [
      {
        capability: "Engines queried today",
        us: "ChatGPT and Claude, live. Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot are rolling out and are not returning data yet.",
        them: "Three engines on Growth at $399/mo; ChatGPT only on the $99/mo Starter tier (published pricing, verified July 2026).",
        edge: "them",
      },
      {
        capability: "Published pricing",
        us: "Quoted on request. No public numbers, which means you cannot size a budget without talking to us.",
        them: "Starter $99/mo, Growth $399/mo, Enterprise quoted (published pricing, verified July 2026).",
        edge: "them",
      },
      {
        capability: "Enterprise depth and ceiling",
        us: "Built around a single measurement loop. No multi-market, multi-segment enterprise deployment to point at.",
        them: "The deepest enterprise ceiling in the category, with quoted tiers well beyond the published ones.",
        edge: "them",
      },
      {
        capability: "Proof: customers, reviews, analyst recognition",
        us: "Pre-launch. No published customer count, no G2 reviews, no analyst recognition.",
        them: "An established customer base and public presence in the category since its early days.",
        edge: "them",
      },
      {
        capability: "Category research and community",
        us: "A public blog that documents our own methodology and its limits. No research index, no event.",
        them: "A large resource hub, its own research index, and the Zero Click conference.",
        edge: "them",
      },
      {
        capability: "Recommendations you can act on",
        us: "Generated from detectors that run against your pages and entity footprint, then tracked as tasks with an owner and a ship date.",
        them: "Analytics on the prompts and answers behind your visibility; acting on them is your team’s job.",
        edge: "us",
      },
      {
        capability: "Attribution of a shipped change",
        us: "Each recommendation opens a 28-day window scoped to the prompts it should affect, and closes with a measured verdict in percentage points.",
        them: "Reports where you stand over time. A measured verdict on a specific change you shipped is not the central object.",
        edge: "us",
      },
      {
        capability: "Threshold for calling a movement real",
        us: "Movement under five percentage points at day 28 is reported as no change, not as a small win.",
        them: "No published threshold we are aware of. Worth asking on the demo — it is a fair question to ask us too.",
        edge: "us",
      },
      {
        capability: "Way in without a sales conversation",
        us: "Free scan: domain and category in, scorecard emailed within 24 hours. No card, but no product access either.",
        them: "Self-serve signup at the $99/mo Starter tier, which is a real product you can buy on a Tuesday.",
        edge: "tie",
      },
    ],
    chooseThem: [
      "You need to know what you will pay before you book a call. Profound publishes $99/mo and $399/mo tiers; we quote on request, and that is a real friction we do not pretend away.",
      "You are an enterprise brand with someone whose job is to read the data. Profound’s depth, multi-tier deployment and customer base are things we cannot match today, and depth converts to decisions when a team owns the output.",
      "Engine coverage is your first filter. Profound’s Growth tier queries three engines today; we query two, with three more rolling out.",
      "Your risk control is references and category presence. A vendor with a research index, a conference and a customer list de-risks the purchase in a way a pre-launch product cannot.",
    ],
    chooseUs: [
      "Your actual problem is attribution: the number moved and nobody can say why, so the next quarter’s budget is an argument rather than a decision.",
      "You want recommendations that arrive as tasks with a ship date, not analytics you still have to translate into work.",
      "You want a vendor that will tell you your last month achieved nothing. Under five percentage points at day 28 is reported as no change, which costs us the easy win.",
      "You want a first read on your domain before any conversation — the free scan returns a scorecard within 24 hours.",
    ],
    faqs: [
      {
        q: "Is ClerAEO AI cheaper than Profound?",
        a: "We cannot answer that honestly, because we quote on request and publish no numbers. Profound’s published pricing, verified July 2026, is $99/mo for Starter, $399/mo for Growth and quoted for Enterprise. If a published price is what you need to run an evaluation this week, that is a point for Profound.",
      },
      {
        q: "Does ClerAEO AI track as many engines as Profound?",
        a: "No. We query ChatGPT and Claude today, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. Profound’s Growth tier covers three engines. If breadth of engine coverage is the deciding factor, several tools in this category, including Profound, beat us right now.",
      },
      {
        q: "What does ClerAEO AI do that Profound does not?",
        a: "It closes the loop after the measurement. Each recommendation ships on a declared date, opens a 28-day attribution window scoped to the prompts it should affect, and ends with a measured verdict in percentage points — improved, declined, or no change. No competitor in this comparison puts a measured outcome on a shipped change at the centre of the product.",
      },
      {
        q: "How reliable are ClerAEO AI’s citation numbers?",
        a: "They come from asking the models the questions your buyers ask and reading the answers, not from observed browsing logs. Where engine metadata lets us separate a retrieved citation from a model-recalled reference we do; where it does not, we flag the reference as unverified rather than folding it into a verified count.",
      },
    ],
  },
  {
    slug: "cleraeo-vs-peec-ai",
    competitor: "Peec AI",
    title: "ClerAEO AI vs Peec AI",
    metaTitle: "ClerAEO AI vs Peec AI: which one should you buy?",
    metaDescription:
      "Peec AI publishes no prices, and neither do we. Here is what actually separates the two, including the cases where Peec is the better buy.",
    verdict:
      "Choose Peec AI if you report AI visibility to clients or stakeholders every month and want a legible, proven product with reviews behind it. Choose ClerAEO AI if your question is whether the work you shipped changed anything, and you want a measured verdict at day 28 rather than a trend line. Neither of us publishes pricing, so budget a sales conversation either way.",
    positioning:
      "Peec AI has grown quickly with agencies and in-house marketing teams, and the reason is legibility rather than depth. It claims 3,000-plus brands and agencies and holds a 4.9/5 rating on G2 — proof of adoption that a pre-launch product simply does not have. Its metric framing is three-part and easy to present: visibility, position and sentiment, which is close to how we think about presence, position and framing, and closer than most of the category gets. It also runs its own comparison pages against Ahrefs, Profound and Semrush, so it is comfortable being evaluated head to head. The one commercial friction, the same one we carry, is that Peec publishes tier names only — Starter, Pro, Advanced, Enterprise — with no public numbers. We will not estimate what those tiers cost.",
    rows: [
      {
        capability: "Published pricing",
        us: "Quoted on request. No public numbers.",
        them: "Tier names published — Starter, Pro, Advanced, Enterprise — with no public numbers (verified July 2026). We will not estimate them.",
        edge: "tie",
      },
      {
        capability: "Engines queried today",
        us: "ChatGPT and Claude, live. Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. This is fewer engines than most established trackers.",
        them: "Peec does not publish a live engine list we can verify, so ask on the call. Assume an established tracker covers more than our two until you have confirmed otherwise.",
        edge: "them",
      },
      {
        capability: "Proof of adoption",
        us: "Pre-launch. No published customer count, no G2 reviews, no analyst recognition.",
        them: "Claims 3,000-plus brands and agencies, and holds 4.9/5 on G2.",
        edge: "them",
      },
      {
        capability: "Reporting to people who do not work on this daily",
        us: "Built for the operator running the loop, not for a monthly client deck.",
        them: "Shaped for agency and stakeholder reporting, which is what a large part of its base buys it for.",
        edge: "them",
      },
      {
        capability: "What gets measured beyond presence",
        us: "Presence, position and framing, reported per engine rather than blended into one score.",
        them: "Visibility, position and sentiment — a three-part framing that covers the same ground.",
        edge: "tie",
      },
      {
        capability: "Recommendations you can act on",
        us: "Generated from detectors that run against your pages and entity footprint, then tracked as tasks with an owner and a ship date.",
        them: "Measurement and comparison views. Deciding what to fix is your team’s job.",
        edge: "us",
      },
      {
        capability: "Attribution of a shipped change",
        us: "A 28-day window opens on the ship date, scoped to the prompts the change should affect, and closes with a measured verdict in percentage points.",
        them: "Trends over time. A verdict tied to a specific change on a specific date is not the central object.",
        edge: "us",
      },
      {
        capability: "Threshold for calling a movement real",
        us: "Under five percentage points at day 28 is reported as no change. Sampling variance eats most small movements.",
        them: "No published threshold we are aware of. Ask it as a demo question — ask us the same one.",
        edge: "us",
      },
      {
        capability: "Free entry point",
        us: "Free scan: domain and category in, scorecard emailed within 24 hours, no card and no call required.",
        them: "No published free tier we can verify; the route in is a conversation.",
        edge: "us",
      },
    ],
    chooseThem: [
      "You present AI visibility to clients or executives every month. Peec is built to be read by people who do not live in the product, and that is a genuine design choice rather than a shortcut.",
      "You want adoption proof before you commit. 3,000-plus brands and agencies claimed and 4.9/5 on G2 is evidence a pre-launch product cannot offer at any price.",
      "You need engine breadth today. We query two engines live; Peec is an established tracker and you should verify its list, but do not assume we cover more.",
      "You want sentiment reported as a first-class metric alongside visibility and position, in a view you can screenshot into a deck without editing.",
    ],
    chooseUs: [
      "Your bottleneck is not the report — it is that the report never tells you what to do next, or whether the last thing you did worked.",
      "You want recommendations delivered as tracked tasks tied to a ship date, so the measurement window has something to measure.",
      "You would rather be told a change did nothing than watch a three-point wiggle get narrated as progress.",
      "You want a scorecard on your own domain before you schedule anything — the free scan returns one within 24 hours.",
    ],
    faqs: [
      {
        q: "How much does Peec AI cost?",
        a: "Peec AI publishes tier names — Starter, Pro, Advanced and Enterprise — but no prices, verified July 2026. The only way to get a figure is to contact them, and we will not estimate it. Build a sales conversation into your evaluation timeline. Our own pricing is also quoted on request, so the same applies to us.",
      },
      {
        q: "Is ClerAEO AI a Peec AI alternative?",
        a: "Only for part of the job. If you need clean visibility, position and sentiment reporting to present to stakeholders, Peec is the more proven product. If your problem is proving whether a shipped change moved the number, that is the loop we are built around, with a 28-day window and a measured verdict at the end.",
      },
      {
        q: "Does ClerAEO AI track more engines than Peec AI?",
        a: "We track ChatGPT and Claude live, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. That is fewer engines than most established trackers in this category, and you should ask Peec directly for its current live list rather than take an assumption from either of us.",
      },
      {
        q: "Can I use both?",
        a: "Some teams will, and it is a reasonable setup: an established tracker for the monthly report, and a fix-and-measure loop for deciding what to ship next and judging whether it worked. If you only have budget for one, buy the one that answers the question your team is actually stuck on.",
      },
    ],
  },
  {
    slug: "cleraeo-vs-otterly",
    competitor: "Otterly.AI",
    title: "ClerAEO AI vs Otterly.AI",
    metaTitle: "ClerAEO AI vs Otterly.AI: an honest comparison",
    metaDescription:
      "Otterly.AI starts at $29/mo and covers four engines. ClerAEO AI covers two and measures whether your fixes worked. An honest side-by-side.",
    verdict:
      "Choose Otterly.AI if you need a presence number this week on a small budget — $29/mo published, four engines, no procurement. It beats us on price, engine coverage and proof, and we will not argue otherwise. Choose ClerAEO AI when your question changes from are we mentioned to did the thing we shipped work, and you want a measured verdict at day 28 instead of a chart.",
    positioning:
      "Otterly.AI is one of the earliest tools in the category and remains one of the simplest, which is a design decision rather than a gap. Published pricing, verified July 2026, runs Lite at $29/mo for 15 prompts across four engines, Standard at $189/mo for 100 prompts with API and MCP access, Premium at $489/mo for 400 prompts, and quoted Enterprise. That $29 entry is the cheapest published starting point in the category. It carries 4.8/5 on G2, a Gartner Cool Vendor recognition and more than twenty named customer logos, and it ships five free GEO tools as a top-of-funnel offer. For a solo consultant or a small team still testing whether AI visibility is a real problem for their brand, that combination is hard to argue with — including by us.",
    rows: [
      {
        capability: "Engines queried today",
        us: "ChatGPT and Claude, live. Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out.",
        them: "Four engines from the $29/mo Lite tier upward (published pricing, verified July 2026).",
        edge: "them",
      },
      {
        capability: "Cost and time to a first number",
        us: "Quoted on request. No published entry price, so evaluation starts with a conversation.",
        them: "$29/mo published, self-serve, tracking the same afternoon you decide to try it.",
        edge: "them",
      },
      {
        capability: "Proof: reviews, analyst recognition, named customers",
        us: "Pre-launch. No published customer count, no G2 reviews, no analyst recognition.",
        them: "4.8/5 on G2, a Gartner Cool Vendor recognition, and more than twenty named logos.",
        edge: "them",
      },
      {
        capability: "Programmatic access",
        us: "Not part of our published offer today.",
        them: "API and MCP access from the $189/mo Standard tier.",
        edge: "them",
      },
      {
        capability: "Free tooling before you buy",
        us: "One free scan: domain and category in, scorecard on your own brand emailed within 24 hours.",
        them: "Five free GEO tools, self-serve, no account required.",
        edge: "tie",
      },
      {
        capability: "What happens after the number",
        us: "Detectors generate specific recommendations, which become tracked tasks with an owner and a ship date.",
        them: "A monitor by design. It reports that your presence rate changed; deciding what to fix is left to you.",
        edge: "us",
      },
      {
        capability: "Attribution of a shipped change",
        us: "A 28-day window opens on the ship date, scoped to the prompts that change should affect, closing with a measured verdict in percentage points.",
        them: "Trend lines over time, with no structural link between a change you shipped and a movement you observed.",
        edge: "us",
      },
      {
        capability: "Threshold for calling a movement real",
        us: "Under five percentage points at day 28 is reported as no change rather than a small win.",
        them: "No published threshold we are aware of. Worth asking, of them and of us.",
        edge: "us",
      },
    ],
    chooseThem: [
      "Budget is the binding constraint. $29/mo published beats every alternative in this comparison, ours included, and no procurement cycle stands between you and a first number.",
      "You need engine breadth now. Four engines from the entry tier against our two live is not close, and roadmaps do not return data.",
      "You want proof before you buy: 4.8/5 on G2, Gartner Cool Vendor recognition and more than twenty named logos are things we cannot offer at any price today.",
      "Your question really is are we mentioned. A monitor answers it well, and paying for a fix-and-measure loop you will not run is wasted money.",
    ],
    chooseUs: [
      "You already know you are under-mentioned and need to know what to fix first, in an order someone can defend in a planning meeting.",
      "You need to prove to a budget holder that a specific change moved a specific number, which requires a declared ship date and a fixed window, not a chart.",
      "You want a stated threshold for real movement — ours is five percentage points at day 28, below which we report no change.",
      "Recommendations, tasks and verdicts sitting in one loop matters more to you than the lowest entry price.",
    ],
    faqs: [
      {
        q: "Is Otterly.AI cheaper than ClerAEO AI?",
        a: "Otterly.AI publishes $29/mo for Lite, $189/mo for Standard and $489/mo for Premium, verified July 2026. We quote on request and publish nothing, so a direct comparison is not possible — but a published $29 entry is the cheapest starting point in the category, and that is a real advantage for a small team testing whether any of this matters yet.",
      },
      {
        q: "Does ClerAEO AI cover more engines than Otterly.AI?",
        a: "No. Otterly covers four engines from its entry tier. We query ChatGPT and Claude live, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. If engine coverage is your first filter, Otterly wins this one outright.",
      },
      {
        q: "When should I move on from a monitoring tool like Otterly.AI?",
        a: "When your question changes. A monitor answers are we mentioned, and it does that cheaply and well. Move when the question becomes what should we fix first and did the last fix work — those need recommendations tied to detectors and a measurement window with a verdict at the end.",
      },
      {
        q: "Can I try ClerAEO AI without talking to sales?",
        a: "You can run the free scan: submit a domain and category, and a scorecard is emailed within 24 hours. That is a read on your brand, not access to the product, so it is a lighter offer than a self-serve subscription at $29/mo.",
      },
    ],
  },
  {
    slug: "cleraeo-vs-scrunch",
    competitor: "Scrunch AI",
    title: "ClerAEO AI vs Scrunch AI",
    metaTitle: "ClerAEO AI vs Scrunch AI: an honest comparison",
    metaDescription:
      "Scrunch AI publishes prices to enterprise and looks at how AI agents crawl your site. ClerAEO AI measures whether a shipped fix moved anything.",
    verdict:
      "Choose Scrunch AI if your concern is how AI agents and crawlers experience your site, or if you need published pricing all the way to enterprise before you can start. Choose ClerAEO AI if the gap in your programme is proving that a change you shipped moved the number, judged at day 28 against a declared ship date. Scrunch is further along on proof, pricing transparency and enterprise readiness.",
    positioning:
      "Scrunch AI coined the term Agent Experience Platform, and the framing is a genuine difference rather than positioning language: most tools in this category look only at the answer, while Scrunch also looks at what a fetcher sees when it arrives at your site. Published pricing, verified July 2026, is $250/mo for Starter billed annually or $300 month-to-month, $417/mo for Growth annually or $500 month-to-month, with per-seat add-ons at $25/mo and a 7-day free trial. Enterprise is quoted but not gated behind a demo, which is rarer in this segment than it sounds. The orientation is enterprise-leaning, and the entry price reflects that — but a buyer can size a budget, start a trial and reach the top of the range without a single call.",
    rows: [
      {
        capability: "Published pricing",
        us: "Quoted on request. No public numbers at any tier.",
        them: "Starter $250/mo annual or $300 month-to-month, Growth $417/mo annual or $500 month-to-month, seats +$25/mo, Enterprise quoted but not gated behind a demo (verified July 2026).",
        edge: "them",
      },
      {
        capability: "How AI agents and crawlers experience your site",
        us: "Not what we measure. Our detectors read your pages and entity footprint; we do not model the fetcher’s experience.",
        them: "The core of the product, and the reason the Agent Experience Platform framing exists.",
        edge: "them",
      },
      {
        capability: "Engines queried today",
        us: "ChatGPT and Claude, live. Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out — fewer engines than most established platforms.",
        them: "Scrunch does not publish a live engine list we can verify. Ask directly, and do not assume we cover more.",
        edge: "them",
      },
      {
        capability: "Enterprise readiness",
        us: "Pre-launch, with no published customer count, no G2 reviews and no analyst recognition to put in front of a procurement team.",
        them: "Enterprise-leaning by design, with per-seat expansion and a quoted enterprise tier already in the open.",
        edge: "them",
      },
      {
        capability: "Trying it before you commit",
        us: "Free scan: domain and category in, scorecard emailed within 24 hours. No card, but no product access either.",
        them: "7-day free trial of the product itself, above a $250/mo starting tier.",
        edge: "tie",
      },
      {
        capability: "Recommendations you can act on",
        us: "Generated from detectors, ranked, and tracked as tasks with an owner and a ship date.",
        them: "Site-side and visibility findings. Turning them into a prioritised, tracked queue is your team’s job.",
        edge: "us",
      },
      {
        capability: "Attribution of a shipped change",
        us: "A 28-day window opens on the ship date, scoped to the prompts the change should affect, closing with a measured verdict in percentage points.",
        them: "Measurement over time. A verdict on one declared change is not the central object of the product.",
        edge: "us",
      },
      {
        capability: "Threshold for calling a movement real",
        us: "Under five percentage points at day 28 is reported as no change, which regularly means telling a customer their month achieved nothing.",
        them: "No published threshold we are aware of. Ask it on the demo, and ask us too.",
        edge: "us",
      },
    ],
    chooseThem: [
      "Your site is large enough that how crawlers and agents fetch it is a real infrastructure question. That is Scrunch’s core, and it is a gap in the rest of the category including us.",
      "You need to size a budget before you talk to anyone. Scrunch publishes annual and month-to-month rates, seat add-ons and an ungated enterprise tier; we publish nothing.",
      "You want to use the product before committing. A 7-day trial gives you the software; our free scan gives you a scorecard.",
      "You are buying for an enterprise team with procurement, seats and a security review ahead of you. Scrunch is built for that shape of purchase and we are not there yet.",
    ],
    chooseUs: [
      "Your site-side hygiene is broadly fine and the open question is what the answers say about you, and whether anything you ship changes that.",
      "You want each recommendation to arrive as a task with a ship date, so a measurement window has a declared change to judge.",
      "You need a defensible answer to why did the number move, in percentage points, tied to one change rather than a quarter of activity.",
      "You want a vendor with a stated floor on what counts as real movement, and the willingness to report no change when that is the honest verdict.",
    ],
    faqs: [
      {
        q: "How much does Scrunch AI cost?",
        a: "Published pricing verified July 2026: Starter at $250/mo billed annually or $300 month-to-month, Growth at $417/mo annually or $500 month-to-month, per-seat add-ons at $25/mo, and a quoted Enterprise tier that is not gated behind a demo. There is a 7-day free trial. Our own pricing is quoted on request, so we cannot offer a like-for-like number.",
      },
      {
        q: "What is an Agent Experience Platform?",
        a: "It is Scrunch AI’s term for treating AI agents and crawlers as a distinct audience for your website, and measuring what they encounter when they arrive rather than only what the answers say afterwards. It is a genuinely different question from the one we measure, and for a large site it is a reasonable place to spend first.",
      },
      {
        q: "Does ClerAEO AI check how AI crawlers see my site?",
        a: "Not in the way Scrunch does. Our detectors read your pages and entity footprint to generate recommendations, and we treat crawler access as a precondition you verify once rather than a surface we model. If that is the centre of your problem, Scrunch is the better fit.",
      },
      {
        q: "Which is better for a small team?",
        a: "Neither of us is the cheap option. Scrunch starts at $250/mo published and leans enterprise; we quote on request and are pre-launch. A small team testing whether AI visibility matters at all is better served by a low-cost monitor first, and should move up only when the question becomes what to fix and whether the fix worked.",
      },
    ],
  },
];
