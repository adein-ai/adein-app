export interface BlogPost {
  slug: string;
  title: string;
  tag: "FUNDAMENTALS" | "PLAYBOOK" | "TEARDOWN" | "RESEARCH" | "PRODUCT";
  minutes: number;
  date: string;
  excerpt: string;
  /** Direct, self-contained answer to the title's question — 40-80 words. Rendered first, styled as the lead. */
  answerFirst: string;
  /** 3-5 scannable takeaways. Rendered as a highlighted box near the top — this is the block most likely to be lifted by an answer engine. */
  keyTakeaways?: string[];
  /** Body as an array of blocks for simple rendering. */
  body: Array<
    | { t: "h2"; text: string }
    | { t: "p"; text: string }
    | { t: "ul"; items: string[] }
  >;
  /** Optional FAQ pairs rendered at the end and emitted as FAQPage schema. 2-4 per post, only where genuinely useful. */
  faqs?: Array<{ q: string; a: string }>;
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "why-your-brand-doesnt-appear-in-chatgpt-answers",
    title: "Why your brand doesn't appear in ChatGPT answers (and how to diagnose it)",
    tag: "FUNDAMENTALS",
    minutes: 8,
    date: "2026-06-15",
    excerpt:
      "Absence from ChatGPT answers usually has one of four causes, and each one has a different fix. Here is how to figure out which one you have.",
    answerFirst:
      "Your brand is missing from ChatGPT answers for one of four reasons: the model never learned about you during training, retrieval can't find a citable page when it searches, your entity is ambiguous so the model isn't sure who you are, or a competitor simply outranks you in the sources the model pulls. Diagnose in that order — the fixes are completely different, and applying the wrong one wastes a quarter.",
    keyTakeaways: [
      "There are four distinct causes of AI invisibility: the model never learned you exist, retrieval cannot find a citable page, your entity is ambiguous, or competitors own the sources being cited.",
      "Diagnose before you fix. The four remedies do not overlap, and applying the wrong one burns a quarter.",
      "Test training memory by asking with browsing off; test retrieval and citation by asking with browsing on and reading which sources get named.",
      "Ahrefs' 1.4M-prompt study found search-sourced content cited 88.5% of the time versus 1.9% for Reddit, so weak search presence usually means weak retrieval presence too.",
      "Single spot-checks are noisy. Run every diagnostic prompt several times before you conclude anything.",
    ],
    body: [
      {
        t: "p",
        text: "The most common mistake we see is treating AI invisibility as one problem. It isn't. A brand that ChatGPT has never heard of and a brand that ChatGPT knows but never cites are in different situations, and the work to fix each is different. Before you touch your content, figure out which failure mode you're in.",
      },
      { t: "h2", text: "Failure mode 1: the model never learned you exist" },
      {
        t: "p",
        text: "Ask ChatGPT directly, with browsing off if you can: what is your brand, what does it do, who is it for. If the model hallucinates, confuses you with someone else, or says it doesn't know, you have a training-data problem. Your brand didn't appear often enough, or consistently enough, in the public web the model was trained on. No amount of on-page optimization fixes this quickly. The fix is presence: consistent descriptions of your brand across your own site, directories, press, and third-party mentions, so the next training run and the retrieval layer both find a coherent story.",
      },
      { t: "h2", text: "Failure mode 2: retrieval can't find a citable page" },
      {
        t: "p",
        text: "When ChatGPT browses, it retrieves pages and then decides which ones to cite. The Ahrefs study of 1.4 million prompts found ChatGPT cites roughly half of the URLs it retrieves — retrieval is necessary but not sufficient. If your pages get fetched but never cited, the page itself is the problem: no direct answer near the top, no extractable claim, or content that restates the question without resolving it. The same study found search-sourced content is cited 88.5% of the time, versus 1.9% for Reddit — the retrieval layer heavily favors pages that already rank in traditional search. If you're invisible in search, you're mostly invisible to retrieval too.",
      },
      { t: "h2", text: "Failure mode 3: your entity is ambiguous" },
      {
        t: "p",
        text: "If your brand shares a name with something else, or your own materials describe you three different ways, the model hedges. It might mention you with caveats, attribute a competitor's product to you, or skip you to avoid being wrong. The tell: ChatGPT knows some facts about you but mixes them with facts about someone else. The fix is entity consistency — same name, same one-line description, same category, everywhere it matters.",
      },
      { t: "h2", text: "Failure mode 4: you lose the source competition" },
      {
        t: "p",
        text: "Sometimes everything works and you still don't appear, because the pages the model retrieves for your target prompts belong to competitors, comparison sites, and industry publications that don't mention you. This is the hardest mode to see without tooling, because nothing is broken — you're just outcompeted in the citation layer. The fix is earning presence in the third-party pages that actually get cited for your prompts, not just publishing more on your own domain.",
      },
      { t: "h2", text: "A diagnosis sequence you can run this week" },
      {
        t: "ul",
        items: [
          "Ask the model about your brand with browsing off. Wrong or empty answer: failure mode 1.",
          "Ask commercial prompts in your category with browsing on. Note which sources get cited. If your pages appear in retrieval but not citations: failure mode 2.",
          "Check whether facts about you get mixed with another entity: failure mode 3.",
          "If the cited sources are all third-party pages that don't mention you: failure mode 4.",
        ],
      },
      {
        t: "p",
        text: "One honest caveat: manual spot-checks are noisy. The same prompt asked twice can produce different answers and different citations, so a single session tells you less than it feels like it does. Run each prompt several times before you conclude anything. This variance is exactly why we built ClerAEO to sample repeatedly rather than trust one answer — but even by hand, repetition beats a single screenshot. Diagnose first, then fix, then measure whether the fix moved anything. Skipping the first step is how AEO budgets get burned.",
      },
    ],
    faqs: [
      {
        q: "How do I tell whether ChatGPT has never heard of my brand or just does not cite it?",
        a: "Ask about your brand with browsing turned off. If the answer is empty, wrong, or confuses you with another company, the model never learned you exist and the fix is presence across the public web. If the answer is broadly right but your pages never appear as sources in browsing-enabled answers, the model knows you and the problem is at the retrieval or citation layer instead.",
      },
      {
        q: "How long does it take to appear in ChatGPT after fixing my pages?",
        a: "Retrieval-backed answers can change within weeks, because browsing fetches your pages fresh. Model-recalled answers reflect training data and lag by months, and no on-page change controls that schedule. Measure the two separately and give any change at least four weeks before you judge it.",
      },
      {
        q: "Why does the same prompt give me different answers every time?",
        a: "Answer engines are stochastic — sampling means different users asking the same question get different answers. That variance is the distribution your buyers actually experience, not an error to remove. Run each prompt several times and read the rate, not the screenshot.",
      },
    ],
  },
  {
    slug: "how-to-get-cited-by-perplexity-what-the-retrieval-layer-rewards",
    title: "How to get cited by Perplexity: what the retrieval layer actually rewards",
    tag: "PLAYBOOK",
    minutes: 7,
    date: "2026-06-19",
    excerpt:
      "Perplexity is a retrieval product first and a language model second. That means citations are won at the search layer, not the prose layer.",
    answerFirst:
      "Perplexity cites pages its retrieval layer can find, fetch, and extract a direct answer from. In practice that rewards four things: ranking in conventional search for the underlying query, a clear extractable answer near the top of the page, a crawlable page that loads without JavaScript gymnastics, and a URL and title that state plainly what the page answers. Win retrieval first; the citation follows.",
    keyTakeaways: [
      "Perplexity is a retrieval product first, so citations are won at the search layer before the prose layer.",
      "Getting fetched is not getting cited — Ahrefs found ChatGPT cites roughly half the URLs it retrieves, discarding pages with no extractable claim.",
      "Answer the question in the first 100 words in a sentence that survives being quoted out of context.",
      "Natural-language URL slugs were cited 89.8% of the time versus 81.1% for non-natural slugs — real, but a modest edge rather than a silver bullet.",
      "Give any change at least four weeks, and treat movement under five percentage points as no change.",
    ],
    body: [
      {
        t: "p",
        text: "A caveat before the playbook: ClerAEO's Perplexity tracking is still rolling out — ChatGPT and Claude are the engines we track live today. What follows is based on how retrieval-augmented answer engines work generally, plus published research on citation behavior, not on our own Perplexity measurement yet. We'd rather say that plainly than imply data we don't have.",
      },
      { t: "h2", text: "Retrieval products inherit search's biases" },
      {
        t: "p",
        text: "Perplexity runs a search, fetches the top results, and synthesizes an answer with citations. This makes it more like a search engine with a writing layer than a chatbot with memory. The practical consequence: the pages that get cited are overwhelmingly pages that already rank. The Ahrefs study of 1.4 million prompts found that for ChatGPT, search-sourced content is cited 88.5% of the time. Perplexity is even more retrieval-dependent by design. If you want Perplexity citations, your first job is boring: rank for the queries behind the prompts.",
      },
      { t: "h2", text: "Retrieval is not citation" },
      {
        t: "p",
        text: "Getting fetched is half the battle. The same Ahrefs data shows ChatGPT cites roughly half the URLs it retrieves — the synthesis layer discards pages that don't contribute an extractable claim. A page gets cited when the model can lift a specific, attributable statement from it. Pages that hedge, bury the answer under 800 words of preamble, or say what everyone else says give the model nothing worth attributing.",
      },
      { t: "h2", text: "What to actually change on the page" },
      {
        t: "ul",
        items: [
          "Answer the question in the first 100 words, in a sentence that survives being quoted out of context.",
          "Make one claim per section that is specific to you — a number, a named tradeoff, a stated limitation. Generic advice is retrievable but not citable.",
          "Use a natural-language URL slug that restates the question. Ahrefs found natural slugs cited 89.8% of the time versus 81.1% for non-natural slugs — a real but modest edge, not a silver bullet.",
          "Serve full content in the initial HTML. If the answer only exists after client-side rendering, assume some fetchers never see it.",
          "Match the page title to the prompt phrasing people actually use, not your internal product language.",
        ],
      },
      { t: "h2", text: "What not to bother with" },
      {
        t: "p",
        text: "You will read that question-format headings double your citations or that a specific schema type adds thirty percent. We have found no primary source for these numbers, and we track this literature closely. Structure your pages for clarity because clarity helps extraction — not because a folklore multiplier promised a specific lift.",
      },
      { t: "h2", text: "How to verify any of this worked" },
      {
        t: "p",
        text: "Pick ten prompts that matter commercially, run them on a schedule, and log whether your domain appears in the citation list. Run each prompt multiple times per check, because answer engines are stochastic and a single run proves nothing. Give any change at least four weeks before you call it — our own product enforces a 28-day window before issuing a verdict for exactly this reason, and reports movement under five percentage points as no change rather than a win. If your measurement standard is looser than that, you'll see progress that isn't there.",
      },
    ],
  },
  {
    slug: "aeo-vs-geo-vs-seo-one-job-each",
    title: "AEO vs GEO vs SEO — one job each, and where they overlap",
    tag: "FUNDAMENTALS",
    minutes: 6,
    date: "2026-06-23",
    excerpt:
      "Three acronyms, three jobs. SEO earns retrieval, GEO earns citation, AEO manages how the answer describes you. Most of the work overlaps; the measurement doesn't.",
    answerFirst:
      "SEO gets your pages ranked so retrieval systems can find them. GEO (generative engine optimization) gets your content cited inside AI-generated answers. AEO (answer engine optimization) is the broader discipline: managing how answer engines describe, rank, and recommend your brand — including answers where no page of yours is cited at all. They overlap heavily in execution; they differ in what you measure and what counts as winning.",
    keyTakeaways: [
      "SEO earns retrieval, GEO earns the citation, AEO manages how the answer describes and ranks your brand.",
      "The execution work overlaps almost completely — one well-built page serves all three jobs.",
      "The measurement does not overlap. An SEO dashboard cannot tell you that ChatGPT calls your product legacy software.",
      "GEO comes from a specific paper (arXiv:2311.09735), which found content changes lifted generative visibility by up to 40% on its benchmark — a ceiling, not an average.",
      "AEO is the widest lens because models also answer from training memory with no page cited at all.",
    ],
    body: [
      {
        t: "p",
        text: "The acronyms multiplied faster than the discipline matured, so here is the cleanest separation we can defend. Reasonable people draw the lines slightly differently — the labels matter less than knowing which job you're doing on a given day.",
      },
      { t: "h2", text: "SEO: earn retrieval" },
      {
        t: "p",
        text: "Search engine optimization remains the foundation, and not just for Google traffic. Answer engines that browse lean heavily on conventional search results to decide what to read. The Ahrefs study of 1.4 million prompts found search-sourced content cited 88.5% of the time in ChatGPT answers, against 1.9% for Reddit. If your page doesn't rank, most retrieval systems never fetch it, and everything downstream is moot. SEO's success metric is unchanged: rankings and organic traffic.",
      },
      { t: "h2", text: "GEO: earn the citation" },
      {
        t: "p",
        text: "GEO as a named discipline comes from the 2023 paper by researchers at Princeton, Georgia Tech, IIT Delhi, and AI2 (arXiv:2311.09735, later published at KDD 2024), which showed that content-side changes — adding citations, quotations, and statistics to pages — lifted visibility in generative engine answers by up to 40% in their benchmark. The unit of success is the citation: your page named as a source inside a generated answer. GEO work is mostly on-page: extractable claims, specific evidence, clear structure.",
      },
      { t: "h2", text: "AEO: manage the answer itself" },
      {
        t: "p",
        text: "Answer engine optimization is the widest lens, and the one we build for. An AI answer can mention your brand, rank you against competitors, describe you accurately or wrongly, and recommend you or hedge — all without citing any page you control. Models also answer from training data with no retrieval at all, and no citation strategy touches those answers. AEO asks: across the prompts that matter to your business, how do answer engines actually talk about you, and is that changing? Its success metrics are presence, position, sentiment, and framing — measured over time, across engines.",
      },
      { t: "h2", text: "Where they overlap" },
      {
        t: "ul",
        items: [
          "A page that ranks (SEO) is far more likely to be retrieved, which is the precondition for citation (GEO).",
          "A cited page (GEO) influences how the answer frames your brand (AEO).",
          "Entity consistency helps all three: search engines, retrieval layers, and models all reward an unambiguous brand.",
          "Almost none of the execution work is triplicated — one well-built page serves all three jobs.",
        ],
      },
      { t: "h2", text: "Where they diverge" },
      {
        t: "p",
        text: "Measurement. An SEO dashboard cannot tell you that ChatGPT describes your product as legacy software, and a citation tracker cannot tell you that Claude recommends your competitor first in nine answers out of ten. Those are AEO facts, and they require asking the engines directly, repeatedly, and reading what comes back. That's the layer we work at: ClerAEO tracks ChatGPT and Claude today, with Perplexity, Gemini, and Copilot rolling out.",
      },
      {
        t: "p",
        text: "If you're allocating effort: keep doing SEO, apply GEO findings to the pages behind your money prompts, and measure at the AEO layer — because the answer, not the ranking, is what your buyer now reads.",
      },
    ],
    faqs: [
      {
        q: "Is AEO just a new name for SEO?",
        a: "No, though the execution overlaps almost entirely. SEO's success metric is a ranking and a click. AEO's is how answer engines describe, position and recommend your brand across a prompt set — including answers where no page of yours is cited and no click is available to measure.",
      },
      {
        q: "What is the difference between GEO and AEO?",
        a: "GEO is the narrower job: getting your content cited as a source inside a generated answer, and it comes from a specific 2023 research paper. AEO is the wider one: managing how the answer itself talks about you, which includes answers produced from training memory with nothing retrieved at all.",
      },
      {
        q: "Should I stop doing SEO and switch to AEO?",
        a: "No. Answer engines that browse lean heavily on conventional search to decide what to read — Ahrefs found search-sourced content cited 88.5% of the time in ChatGPT answers. If your page does not rank, most retrieval systems never fetch it. SEO is the precondition, not the alternative.",
      },
    ],
  },
  {
    slug: "entity-consistency-the-boring-fix-that-moves-ai-visibility-most",
    title: "Entity consistency: the boring fix that moves AI visibility most",
    tag: "PLAYBOOK",
    minutes: 7,
    date: "2026-06-27",
    excerpt:
      "Before you write another blog post, make sure every description of your brand on the internet agrees with every other one. It is dull work and it compounds.",
    answerFirst:
      "Entity consistency means every public description of your brand — your site, LinkedIn, directories, press, partner pages — uses the same name, the same one-line description, and the same category. Models triangulate what you are from many sources; when the sources disagree, the model hedges, mixes you up with someone else, or leaves you out. Fixing this is unglamorous audit work, but it's the highest-leverage first move for most brands we see.",
    keyTakeaways: [
      "Models triangulate what your brand is from many sources. Contradiction between those sources makes them hedge, confuse you, or skip you.",
      "Write one canonical version — one name, one description under 25 words, one category — then propagate it in order of authority.",
      "Consistency repair upgrades every source you already have at once, which is why it beats publishing more new content.",
      "Browsing-backed answers respond within weeks; pure model-recall answers lag by months. Measure them separately.",
      "The audit is two focused days: read the first thirty results for your brand name as competing claims about one entity.",
    ],
    body: [
      {
        t: "p",
        text: "When a language model answers a question about your category, it isn't reading one page. It's drawing on a compressed memory of everything it trained on, plus whatever retrieval fetched. Both layers work by triangulation: the model's confidence about what your brand is comes from how many independent sources say the same thing. Consistency is the signal. Contradiction is noise, and models respond to noise the way careful people do — they hedge or stay silent.",
      },
      { t: "h2", text: "What inconsistency looks like in practice" },
      {
        t: "ul",
        items: [
          "Your homepage says AI-powered revenue platform, your LinkedIn says sales analytics tool, a 2022 press release says CRM plugin. The model doesn't pick your favorite — it averages, or picks the oldest and most repeated.",
          "Your brand is styled three ways: Acme AI, AcmeAI, Acme.ai. To an entity-resolution system these may be three weak entities instead of one strong one.",
          "You renamed a product two years ago and never updated third-party listings. Answer engines still recommend the dead name.",
          "You share a name with a company in another industry, and nothing on your pages disambiguates you. Their facts bleed into your answers.",
        ],
      },
      { t: "h2", text: "The audit: two focused days" },
      {
        t: "p",
        text: "Search your brand name and read the first thirty results the way a model would — as competing claims about a single entity. Collect every distinct description into a spreadsheet: exact name used, one-line description, category label, and whether it's current. Then write the canonical version once: one name, one description under 25 words, one category. This document is now the source of truth, and the rest of the work is propagation.",
      },
      { t: "h2", text: "The propagation: fix in order of authority" },
      {
        t: "ul",
        items: [
          "Your own domain first: homepage, about page, footer, meta descriptions. These should agree word-for-word on the one-liner.",
          "Profiles you control: LinkedIn, Crunchbase, GitHub, app marketplaces, review platforms.",
          "Third-party pages you can influence: partner listings, directory entries, integration pages. Send the canonical description; most maintainers will paste it verbatim.",
          "Old press and content you can't edit: outweigh it. Enough current, consistent mentions dilute a stale description over time.",
        ],
      },
      { t: "h2", text: "Why this moves the number more than new content" },
      {
        t: "p",
        text: "New content adds one more source. Consistency repair upgrades every source you already have from noise to signal, simultaneously. For an established brand with a messy footprint, that's dozens of corrections landing at once — which is why we call it the highest-leverage first move rather than the most exciting one.",
      },
      { t: "h2", text: "Honest limits" },
      {
        t: "p",
        text: "This is slow to show up in model-recalled answers, because those reflect training data with a lag measured in months. Retrieval-backed answers respond faster, since fetched pages are read fresh. Expect movement on browsing-enabled prompts within weeks and on pure-recall prompts much later. Measure both separately, give it a proper window, and hold a hard line on what counts: in ClerAEO's own verdicts, movement under five percentage points at day 28 is reported as no change. Consistency work usually clears that bar — but only the measurement can tell you, and sometimes the honest verdict is that it hasn't yet.",
      },
    ],
  },
  {
    slug: "what-share-of-voice-means-when-there-is-only-one-answer",
    title: "What “share of voice” means when there's only one answer",
    tag: "FUNDAMENTALS",
    minutes: 6,
    date: "2026-07-01",
    excerpt:
      "In search you could rank fourth and still get traffic. In an AI answer there is one answer, and you're either in it or you're not. Share of voice needs redefining.",
    answerFirst:
      "In AI answers, share of voice is the percentage of sampled answers in which your brand appears, across a fixed prompt set, over repeated runs. There is no page two: for any single answer, your visibility is binary. The metric only becomes meaningful in aggregate — many prompts, many runs, tracked over time — because answer engines are stochastic and one answer tells you almost nothing.",
    keyTakeaways: [
      "Share of voice in AI answers is the percentage of sampled answers containing your brand, across a fixed prompt set, over repeated runs.",
      "There is no page two. For any single answer your visibility is binary, so the metric only means anything in aggregate.",
      "Split the number into presence, position and framing — a presence rate alone flatters brands that appear as the cautionary example.",
      "Fix the prompt set before you measure, or the number is not comparable to itself over time.",
      "Answer variance is not noise to engineer away; it is the distribution your buyers actually experience.",
    ],
    body: [
      {
        t: "p",
        text: "Search built a generation of metrics on the assumption of a results page: ten positions, measurable click-through at each, partial credit for ranking anywhere. An answer engine breaks that assumption. The user asks, the engine writes one answer, and the brands inside that answer are the only brands that exist for that user in that moment. Everyone else got zero.",
      },
      { t: "h2", text: "Binary per answer, continuous in aggregate" },
      {
        t: "p",
        text: "The way to recover a usable metric is sampling. Ask the same prompt many times, across the prompts that matter, and count: in what fraction of answers does your brand appear? That fraction is your share of voice. It behaves like a probability, because it is one — an estimate of the chance a real buyer asking a real question sees you at all. Run one prompt once and you have a coin flip's worth of information. Run a prompt set on a schedule and you have a trend line.",
      },
      { t: "h2", text: "Appearance is not the whole story" },
      {
        t: "p",
        text: "Two brands can both appear in 60% of answers and have very different businesses. One is named first and recommended; the other appears in a but-consider-alternatives clause. So we split the metric into layers: presence (are you in the answer), position (first mention, or fifth), and framing (recommended, listed neutrally, or hedged against). A presence number alone flatters brands that appear as the cautionary example.",
      },
      { t: "h2", text: "Why the stochasticity is a feature of the measurement" },
      {
        t: "p",
        text: "It's tempting to treat answer variance as noise to engineer away. It isn't noise — it's the actual distribution your buyers experience. Different users asking the same question get different answers, so the honest metric is a rate, not a screenshot. This also sets the bar for what counts as change: if your presence rate moves from 42% to 45%, you likely watched sampling error, not progress. ClerAEO's rule is that movement under five percentage points at the day-28 mark is reported as no change. That threshold costs us the ability to celebrate small wins, and it saves customers from celebrating fake ones.",
      },
      { t: "h2", text: "Practical implications" },
      {
        t: "ul",
        items: [
          "Fix the prompt set before you measure. A share-of-voice number is only comparable to itself over time if the denominator stays constant.",
          "Sample each prompt multiple times per period. Single runs produce trend lines made of dice rolls.",
          "Track engines separately. Your ChatGPT presence and your Claude presence are different numbers moved by different mechanisms — we track those two live today, with more engines rolling out.",
          "Report position and framing next to presence, or the number will mislead someone in your own company.",
        ],
      },
      {
        t: "p",
        text: "The one-answer world is less forgiving than the ten-blue-links world, but it's more honest about what marketing always was: a fight to be the answer, not a fight to be on the list. Measure it like a probability, judge it over weeks, and distrust any single answer — including a good one.",
      },
    ],
    faqs: [
      {
        q: "How do you calculate share of voice in AI answers?",
        a: "Fix a prompt set, run every prompt many times per period against each engine, and count the fraction of sampled answers in which your brand appears. That fraction is the metric. It behaves like a probability because it is one — an estimate of the chance a real buyer asking a real question sees you at all.",
      },
      {
        q: "How much movement in an AI visibility number is real?",
        a: "Less than you would like. A move from 42% to 45% is usually sampling error rather than progress. ClerAEO reports movement under five percentage points at day 28 as no change, which costs the ability to celebrate small wins and prevents celebrating fake ones.",
      },
    ],
  },
  {
    slug: "how-answer-engines-choose-sources-what-the-research-shows",
    title: "How answer engines choose sources — what the research actually shows",
    tag: "RESEARCH",
    minutes: 9,
    date: "2026-07-06",
    excerpt:
      "There are two solid public studies on citation behavior and a large pile of folklore. Here is what's actually supported, and three popular claims we can't source.",
    answerFirst:
      "The supportable picture: answer engines lean heavily on conventional search to pick sources, cite only a fraction of what they retrieve, and reward pages with extractable, evidence-backed claims. The GEO paper showed content changes can lift generative visibility by up to 40%; Ahrefs' 1.4M-prompt study showed search-sourced content dominates citations. Beyond that, most specific numbers you'll read — heading tricks, schema multipliers — have no primary source we can find.",
    keyTakeaways: [
      "Two studies carry most of the evidence base: the GEO paper (arXiv:2311.09735) and Ahrefs' observational study of 1.4 million prompts.",
      "The GEO paper found citations, quotations and statistics lifted generative visibility by up to 40% on a benchmark — a ceiling, not a guarantee about your pages.",
      "Ahrefs found ChatGPT cites roughly half of retrieved URLs, and that search-sourced content is cited 88.5% of the time against 1.9% for Reddit.",
      "Three widely repeated claims — 2x for question headings, 40% for heading consistency, 30% for FAQPage schema — have no primary source we can find.",
      "Neither study covers model-recalled answers, where the engine responds from training memory with nothing fetched.",
    ],
    body: [
      {
        t: "p",
        text: "AEO is young enough that a handful of real studies carry the whole evidence base, and long enough in the tooth that folklore has calcified around them. This post separates the two. We cite what we can, and we name what we can't.",
      },
      { t: "h2", text: "Finding 1: content-side changes measurably move visibility" },
      {
        t: "p",
        text: "The foundational work is the GEO paper (arXiv:2311.09735) from researchers at Princeton, Georgia Tech, IIT Delhi, and AI2, published at KDD 2024. They tested nine content modifications against a benchmark of generative-engine queries and found the best-performing changes — adding citations, quotations from sources, and statistics — improved a page's visibility in generated answers by up to 40%. Two things practitioners routinely drop from that sentence: up to is a ceiling, not an average, and the result comes from a benchmark, not a guarantee about your pages. Still, the direction is solid: evidence-dense pages get surfaced more than stylistically identical pages without evidence.",
      },
      { t: "h2", text: "Finding 2: retrieval runs through search, and citation is selective" },
      {
        t: "p",
        text: "The largest observational dataset is Ahrefs' study of 1.4 million prompts. Three results matter. First, ChatGPT cites roughly half of the URLs it retrieves — so getting fetched is the entry ticket, not the prize. Second, search-sourced content is cited 88.5% of the time, against 1.9% for Reddit — the citation layer is, in practice, downstream of conventional search rankings. Third, pages with natural-language URL slugs were cited 89.8% of the time versus 81.1% for non-natural slugs — a real gap, though small enough that nobody should rebuild their URL structure expecting a transformation.",
      },
      { t: "h2", text: "Three popular claims we cannot source" },
      {
        t: "ul",
        items: [
          "Question-format headings get 2x citations. Repeated across dozens of AEO articles; none links a study. We can't find a primary source.",
          "Consistent heading levels produce 40% more citations. The number appears to be a mutation of the GEO paper's unrelated 40% figure. No study we can find tests heading levels at all.",
          "FAQPage schema adds 30% more citations. Schema markup helps search engines parse pages, but we can find no controlled test tying any schema type to a citation lift of any size.",
        ],
      },
      {
        t: "p",
        text: "None of these practices is harmful — clear headings and structured markup are fine hygiene. The problem is the precision. A made-up multiplier gets budget allocated and expectations set, and when the lift doesn't arrive, the whole discipline loses credibility. If someone quotes a number, ask for the study. That one habit filters most of what's wrong with AEO content.",
      },
      { t: "h2", text: "What the research doesn't cover" },
      {
        t: "p",
        text: "Both studies examine citation behavior — answers with retrieval in the loop. Neither tells you much about model-recalled answers, where the engine answers from training memory with no sources fetched. Those answers move on slower timescales and respond to different work, mostly entity presence and consistency across the corpus. Public research here is thin, and we'd rather flag the gap than fill it with confident guesses.",
      },
      { t: "h2", text: "What we do with this at ClerAEO" },
      {
        t: "p",
        text: "Our recommendations engine only ships advice in two categories: things with a primary source (the two studies above, and their successors as they appear) and things we can verify mechanically on your pages, like whether an answer exists above the fold or whether your entity descriptions agree. If a tactic has neither a study nor a mechanism, it doesn't go in the product. That rules out some popular advice, and we're comfortable with that.",
      },
    ],
  },
  {
    slug: "llms-txt-what-it-does-what-it-doesnt-and-whether-to-bother",
    title: "llms.txt: what it does, what it doesn't, and whether to bother",
    tag: "RESEARCH",
    minutes: 6,
    date: "2026-07-10",
    excerpt:
      "llms.txt is a proposed convention, not a standard, and no major engine has confirmed using it. Here is the honest case for the 30 minutes it costs anyway.",
    answerFirst:
      "llms.txt is a proposed convention: a markdown file at your domain root that gives AI systems a curated map of your most important pages. What it doesn't do is anything confirmed — no major answer engine has publicly committed to consuming it, adoption sits at roughly 5-10% per OrganiKPI's testing, and no independently measured citation lift exists. Our verdict: it costs 30 minutes, carries no risk, and might pay off. Do it, expect nothing.",
    keyTakeaways: [
      "llms.txt is a proposed convention from 2024, not a standard, and no standards body has adopted it.",
      "No major answer engine has publicly committed to consuming it, and no independently measured citation lift exists.",
      "Adoption sits at roughly 5-10% of sites per OrganiKPI's testing, which weakens the incentive for engines to build consumption for it.",
      "Do it anyway: 30 minutes, zero downside risk, and a useful forcing function for naming your ten most important pages.",
      "Do not buy it as a service, and do not report it internally as an AI visibility win.",
    ],
    body: [
      { t: "h2", text: "What it actually is" },
      {
        t: "p",
        text: "The proposal, from Jeremy Howard in 2024, is simple: put a file at /llms.txt containing a plain-markdown summary of your site — what it is, and a curated list of your key pages with one-line descriptions. The idea borrows the shape of robots.txt but inverts the intent: robots.txt tells crawlers what to skip; llms.txt tells language models what matters. A companion pattern, llms-full.txt, inlines full page content for systems that want everything in one fetch.",
      },
      { t: "h2", text: "What it is not" },
      {
        t: "ul",
        items: [
          "Not a standard. No standards body has adopted it, and there is no spec compliance to fail.",
          "Not confirmed infrastructure. OpenAI, Anthropic, Google, and Perplexity have not publicly committed to consuming llms.txt in their answer products.",
          "Not access control. It grants and restricts nothing; robots.txt and crawler user-agent rules still do that job.",
          "Not measured. Per OrganiKPI's testing, adoption sits around 5-10% of sites, and there is no independently measured citation lift from adding one. We know of no study showing it moves visibility.",
        ],
      },
      { t: "h2", text: "The honest case for doing it anyway" },
      {
        t: "p",
        text: "The cost is one static file and 30 minutes. The downside risk is zero — no engine penalizes you for having it. The upside is a lottery ticket: if any engine starts consuming it, early adopters get whatever benefit exists on day one, and some smaller agents and developer tools already fetch it opportunistically. There's also a side benefit that has nothing to do with machines: writing a one-page curated summary of your site is a useful forcing function. If you can't say what your ten most important pages are and why, that's worth discovering.",
      },
      { t: "h2", text: "The honest case against expecting anything" },
      {
        t: "p",
        text: "The major engines already have crawling and retrieval pipelines built around HTML and search indexes; a parallel markdown channel solves a problem they may not feel they have. Adoption at 5-10% means models can't rely on it existing, which weakens the incentive to build consumption for it. And because no measurable lift has been demonstrated, any agency selling llms.txt creation as a visibility service is selling the 30-minute task, not a result. If it appears as a line item on a proposal, ask what evidence backs it.",
      },
      { t: "h2", text: "If you do it, do it like this" },
      {
        t: "ul",
        items: [
          "Keep it short and curated — your 10-20 most important pages, not a sitemap dump.",
          "Write the one-line descriptions to match your canonical entity description everywhere else. Consistency is the real signal; this file is one more place to reinforce it.",
          "Regenerate it when your site structure changes, or it becomes one more stale description working against you.",
          "Don't buy it as a service, and don't report it to anyone as an AI visibility win.",
        ],
      },
      {
        t: "p",
        text: "Where this sits in our own priority stack: below entity consistency, below fixing the pages behind your money prompts, below earning third-party mentions — and above nothing, because almost everything else costs more than 30 minutes. Calibrate accordingly.",
      },
    ],
    faqs: [
      {
        q: "Does llms.txt actually improve AI visibility?",
        a: "There is no evidence that it does. No major answer engine has publicly committed to consuming the file, and we know of no independently measured citation lift from adding one. Anyone selling llms.txt creation as a visibility service is selling a 30-minute task, not a result.",
      },
      {
        q: "Is llms.txt the same as robots.txt?",
        a: "No. They borrow the same shape and invert the intent. robots.txt tells crawlers what to skip and is honoured as an access convention; llms.txt tells language models which of your pages matter and grants or restricts nothing.",
      },
      {
        q: "Should I create an llms.txt file?",
        a: "Yes, but expect nothing from it. The cost is one static file and about 30 minutes, the downside risk is zero, and the upside is a lottery ticket if an engine starts consuming it. Keep it to your 10-20 most important pages and regenerate it when your site changes.",
      },
    ],
  },
  {
    slug: "should-you-allow-gptbot-the-block-training-allow-search-split",
    title: "Should you allow GPTBot? The block-training / allow-search split",
    tag: "PLAYBOOK",
    minutes: 7,
    date: "2026-07-14",
    excerpt:
      "OpenAI runs separate crawlers for training and for search, which means block AI is no longer one decision. For most brands, blocking retrieval is self-sabotage.",
    answerFirst:
      "For most brands, yes — allow GPTBot, and definitely allow the search and user-triggered crawlers. OpenAI splits its crawling: GPTBot gathers training data, OAI-SearchBot serves ChatGPT search, and ChatGPT-User handles live user-triggered fetches. Blocking the search crawlers removes you from retrieval-backed answers — the ones you can influence fastest. The defensible split is publishers protecting paid content blocking training crawlers while allowing search ones. Blocking everything makes you invisible, not protected.",
    keyTakeaways: [
      "OpenAI runs separate crawlers: GPTBot for training, OAI-SearchBot for the search index, ChatGPT-User for live user-triggered fetches.",
      "Blocking the search and user-triggered crawlers removes you from retrieval-backed answers, which is the fastest loop you can influence.",
      "Block-training / allow-search is coherent for publishers whose content is the product. A SaaS company copying that robots.txt is borrowing someone else's tradeoff.",
      "Blocking training crawlers does not erase you from models — it just means their picture of you comes entirely from sources you do not control.",
      "Verify reality matches the decision: CDN defaults and old security plugins routinely block AI crawlers on sites whose teams believe they are open.",
    ],
    body: [
      {
        t: "p",
        text: "In 2023, blocking AI crawlers became a statement of principle for many sites. In 2026, with a measurable share of buying research happening inside answer engines, the same robots.txt line is a business decision with a visibility price. The good news is you no longer have to make it as one decision, because the crawling itself has split.",
      },
      { t: "h2", text: "Three crawlers, three jobs" },
      {
        t: "ul",
        items: [
          "GPTBot: collects content for training future models. Blocking it means future models learn less about you from your own site — though they still learn from every third-party page that mentions you.",
          "OAI-SearchBot: builds the index behind ChatGPT search. Blocking it removes your pages from search-backed answers.",
          "ChatGPT-User: fetches pages live when a user's question triggers browsing. Blocking it means even a user directly asking about your content gets a fetch failure.",
        ],
      },
      {
        t: "p",
        text: "Anthropic, Google, and Perplexity operate analogous crawlers with their own user-agent strings, and the same logic applies across vendors: training collection and answer-time retrieval are different pipes, controllable separately in robots.txt. Check each vendor's current documentation for exact user-agent names — they change, and a stale robots.txt quietly blocks more or less than you decided to.",
      },
      { t: "h2", text: "The case for allowing everything" },
      {
        t: "p",
        text: "If your business depends on being found and recommended — which is what AEO is — your site is your primary evidence about yourself. Retrieval-backed answers are also the fastest feedback loop you have: a page improved today can be fetched tomorrow, while training-data effects take months to surface. Blocking retrieval crawlers cuts the one loop you can actually iterate on. And blocking training crawlers doesn't erase you from models; it just means the models' picture of you is assembled entirely from sources you don't control. For most B2B brands, that trade is all downside.",
      },
      { t: "h2", text: "The case for the split" },
      {
        t: "p",
        text: "The block-training, allow-search position makes sense for businesses whose content is the product: publishers, research firms, paywalled data. Their concern is models reproducing the substance of paid work without sending the reader anywhere. Blocking GPTBot while allowing OAI-SearchBot and ChatGPT-User keeps them visible and citable in answers while withholding bulk training collection. It's a coherent stance — for that business model. A SaaS company copying a news publisher's robots.txt is applying someone else's tradeoff to a problem it doesn't have.",
      },
      { t: "h2", text: "Decide, then verify" },
      {
        t: "p",
        text: "Whatever you choose, check that reality matches the decision. Read your actual robots.txt — we regularly see CDN defaults and old security plugins blocking AI crawlers on sites whose teams believe they're open. Check server logs for the crawler user-agents to confirm fetches are happening and returning 200s, not challenge pages from bot protection. One honest limit on measurement: you can verify crawlers can reach you, and you can track whether you appear in answers — ClerAEO does the latter across ChatGPT and Claude today — but attributing a visibility change to a robots.txt change alone is rarely clean, because it never ships in isolation. Treat crawler access as a precondition you verify once, not a lever you tune.",
      },
    ],
    faqs: [
      {
        q: "Should I block GPTBot in robots.txt?",
        a: "For most brands, no. Blocking GPTBot only stops training collection from your own site — models still learn about you from every third-party page that mentions you, meaning their picture of you is assembled entirely from sources you do not control. The genuine case for blocking it belongs to publishers whose content is the product.",
      },
      {
        q: "What is the difference between GPTBot, OAI-SearchBot and ChatGPT-User?",
        a: "GPTBot collects content for training future models. OAI-SearchBot builds the index behind ChatGPT search. ChatGPT-User fetches pages live when a user's question triggers browsing. They are separate pipes, controllable separately in robots.txt, and blocking the last two removes you from retrieval-backed answers.",
      },
      {
        q: "How do I check whether AI crawlers can actually reach my site?",
        a: "Read your live robots.txt rather than the version you think you shipped, then check server logs for the crawler user-agents to confirm fetches return 200s and not challenge pages from bot protection. CDN defaults and old security plugins regularly block AI crawlers on sites whose teams believe they are open.",
      },
    ],
  },
  {
    slug: "reading-an-ai-answer-like-an-analyst-position-framing-hedging",
    title: "Reading an AI answer like an analyst: position, framing, hedging",
    tag: "TEARDOWN",
    minutes: 8,
    date: "2026-07-18",
    excerpt:
      "Being mentioned is the weakest possible reading of an AI answer. Position, framing, and hedging language carry most of the commercial information.",
    answerFirst:
      "Read every AI answer on three axes. Position: where you appear — first mention carries the recommendation weight, late mentions are also-rans. Framing: the role the answer assigns you — the recommended pick, one option among several, or the cautionary contrast. Hedging: the qualifier density around your name — words like however, though some users report, and may be suitable if. A brand mentioned fifth, framed as legacy, and wrapped in caveats is losing while technically present.",
    keyTakeaways: [
      "Read every answer on three axes: position, framing and hedging. Presence alone is the weakest possible reading.",
      "Order of mention functions as a ranking. Track first-mention rate as its own metric alongside presence.",
      "Framing casts you in a role: the pick, the list member, the contrast, or the category ghost whose positioning language is attached to a competitor's name.",
      "Hedging density around your name is diagnostic, and rising hedging often precedes any movement in presence numbers.",
      "Framing classification is a judgment call with an error rate, so trust movements that persist across samples, not single answers.",
    ],
    body: [
      {
        t: "p",
        text: "Most teams check AI answers the way they once checked rankings: are we in there, yes or no. But an answer is prose, and prose carries judgment in every clause. Two answers that both mention you can be a recommendation and a warning. Here is the reading method we use, axis by axis, with the patterns to look for.",
      },
      { t: "h2", text: "Position: the order is the ranking" },
      {
        t: "p",
        text: "Answer engines rarely say ranked list out loud, but the order of mention functions as one. The brand named first — especially in the opening sentence, before any list — inherits the authority of the whole answer. Brands introduced later, inside a for-alternatives-consider construction, are being presented as the fallback. Track first-mention rate as its own metric across your prompt set. A brand present in 70% of answers but first in 5% has a very different problem from one present in 40% but first in 30%.",
      },
      { t: "h2", text: "Framing: what role did the answer cast you in" },
      {
        t: "ul",
        items: [
          "The pick: the answer's structure builds toward you. Your name appears with verbs like recommended, best suited, the strongest option.",
          "The list member: you appear in an enumeration with parallel structure and no differentiation. Neutral, and fragile — list members get swapped between runs.",
          "The contrast: you exist in the answer to make someone else look good. Unlike X, which requires… is a mention that costs you deals.",
          "The category ghost: your category is described in words lifted from your positioning, but a competitor's name sits in the sentence. Painful, and common for category creators.",
        ],
      },
      { t: "h2", text: "Hedging: count the qualifiers" },
      {
        t: "p",
        text: "Models signal uncertainty and mixed evidence with hedging language, and its density around your brand is diagnostic. Clean recommendations read declaratively: X does Y. Hedged ones accumulate distance: X is generally considered, some users report, may be a fit for certain teams. Heavy hedging usually traces back to contradictory sources — old reviews disagreeing with new positioning, or unresolved entity confusion. When we see hedging density rise in a brand's answers over time, it's often the earliest visible symptom of a source-level problem, showing up before presence numbers move at all.",
      },
      { t: "h2", text: "A worked contrast" },
      {
        t: "p",
        text: "Consider two invented answers to which tool should a small team pick. First: For most small teams, AlphaTool is the strongest choice; BetaTool and GammaTool are worth a look for niche cases. Second: Options include BetaTool, GammaTool, and AlphaTool, though AlphaTool has drawn mixed feedback on pricing. AlphaTool is present in both. In the first it's positioned first, framed as the pick, unhedged. In the second it's positioned last, framed as a list member, and carries the only negative clause in the answer. A presence tracker scores these identically. An analyst doesn't.",
      },
      { t: "h2", text: "Doing this at scale, honestly" },
      {
        t: "p",
        text: "One answer read closely is an anecdote; the method only pays when applied across a prompt set, over repeated runs, with the same rubric every time — which is the layer ClerAEO automates for ChatGPT and Claude today. Two limits worth stating. Classifying framing and hedging is a judgment call, automated or human, and edge cases get mislabeled; we treat single-answer classifications as noisy and only trust movements that persist across samples. And an answer's framing can shift between runs of the same prompt, so read rates, not screenshots. The close-reading skill still matters — it's what tells you which number to go investigate.",
      },
    ],
  },
  {
    slug: "why-a-visibility-score-without-attribution-is-a-vanity-metric",
    title: "Why a visibility score without attribution is a vanity metric",
    tag: "PRODUCT",
    minutes: 7,
    date: "2026-07-22",
    excerpt:
      "A number that goes up is not the same as a number you can act on. If your visibility score can't say what caused it to move, it can't guide the next dollar.",
    answerFirst:
      "A visibility score tells you where you stand; attribution tells you why the number moved. Without attribution, a score that rises can't tell you what to do more of, and a score that falls can't tell you what to fix — every movement is a Rorschach test your team reads optimistically. A metric you can't act on is a vanity metric, however rigorously it's computed. The useful unit isn't the score; it's the change-verdict pair: we shipped this, and here is what it did.",
    keyTakeaways: [
      "A score tells you where you stand; attribution tells you why it moved. Without the second, the first cannot guide the next dollar.",
      "Teams reliably attribute rises to their own work and falls to the algorithm — that is how a metric becomes a mood.",
      "AEO attribution cannot be causal, but it can be structural: tie every measurement window to a change declared in advance.",
      "A verdict system that cannot say nothing happened cannot be trusted when it says something did.",
      "The question to ask any vendor, including us: when this number moves, how do I know why?",
    ],
    body: [
      {
        t: "p",
        text: "The first generation of AI visibility tools converged on a familiar deliverable: a score, a trend line, a dashboard. We ship a score too, so this isn't a takedown of scores. It's an argument about what a score is for — and what has to sit next to it before it deserves budget.",
      },
      { t: "h2", text: "The failure mode: a number in search of a story" },
      {
        t: "p",
        text: "Your score goes from 54 to 61. What happened? Maybe the three blog posts you shipped. Maybe the entity cleanup. Maybe the engine changed its retrieval behavior, or your competitor's pricing controversy pushed them out of answers, or the sampling variance we all live with rolled in your favor. A score alone cannot distinguish these — and teams reliably attribute rises to their own work and falls to the algorithm. That's how a metric becomes a mood.",
      },
      { t: "h2", text: "What attribution means here, concretely" },
      {
        t: "p",
        text: "Attribution in AEO can't be causal in the clinical-trial sense — you can't run a randomized experiment on ChatGPT's answers. What you can do is make attribution structural: tie every measurement window to a declared change. In ClerAEO, the working unit is a recommendation you ship on a date, an attribution window that opens on that date, and a measured verdict at day 28 comparing your presence rate on the affected prompts before and after. The score still exists, but movement is always read against a declared change, on a scoped prompt set, over a fixed window.",
      },
      { t: "h2", text: "The verdict has to be allowed to say nothing happened" },
      {
        t: "p",
        text: "This is the uncomfortable part, and the part we think matters most. Answer-engine sampling is noisy; small movements are usually noise. So our verdicts have a floor: at day 28, movement under five percentage points is reported as no change. Not modest improvement. No change. This costs us — a tool that regularly tells you your last month of work didn't move the number is harder to love than one that always finds a win. But a verdict system that can't say nothing happened can't be trusted when it says something did.",
      },
      { t: "h2", text: "Honest limits of our approach" },
      {
        t: "ul",
        items: [
          "Windowed attribution is inference, not proof. If two changes ship in overlapping windows, or an engine updates mid-window, the verdict is confounded — we surface the overlap rather than pretend it away.",
          "28 days is a chosen tradeoff. Retrieval-side changes can land faster; training-side changes can take far longer. One window can't fit both, and ours is tuned for the retrieval loop.",
          "The five-point threshold trades sensitivity for reliability. A real 3-point gain gets called no change. We accept missing small wins to avoid manufacturing fake ones.",
          "We measure ChatGPT and Claude live today. A verdict is a verdict about those engines, not about AI in general.",
        ],
      },
      { t: "h2", text: "The question to ask any tool, including ours" },
      {
        t: "p",
        text: "When this number moves, how do I know why? If the answer involves a scoring methodology but no link between changes and windows, you're buying a mood ring with good typography. If the answer includes a mechanism for saying your work didn't move it — that's a tool trying to earn the next decision, not just renew the subscription.",
      },
    ],
  },
  {
    slug: "the-28-day-loop-shipping-a-fix-and-proving-it-moved",
    title: "The 28-day loop: shipping a fix and proving it moved",
    tag: "PRODUCT",
    minutes: 8,
    date: "2026-07-27",
    excerpt:
      "The core operating rhythm of AEO work: one declared change, one scoped prompt set, one 28-day window, one measured verdict. Here is the loop end to end.",
    answerFirst:
      "The 28-day loop is: pick one recommendation, ship it on a declared date, open an attribution window scoped to the prompts that change should affect, sample those prompts throughout the window, and read the verdict at day 28 — improved, declined, or no change, where movement under five percentage points is reported as no change. One change per window wherever possible, because two overlapping changes produce one unattributable result. The loop's output isn't a score; it's an answer to did that work.",
    keyTakeaways: [
      "The loop is five steps: declare one change with a ship date, scope the prompts it should affect, sample through the window, read the verdict at day 28, then start again.",
      "Scoping makes the verdict both sensitive and falsifiable, because you said in advance where the effect should appear.",
      "Three verdicts are possible — improved, declined, no change — with movement under five percentage points reported as no change.",
      "One change per window. Ship three things into one window and you get one verdict about three causes.",
      "The loop is not a laboratory: mid-window engine updates get absorbed into the result, and slow-burn entity work can outlast 28 days.",
    ],
    body: [
      {
        t: "p",
        text: "Most marketing measurement fails at the joint between activity and outcome: work ships continuously, numbers wiggle continuously, and narrative fills the gap. The 28-day loop is our attempt to rebuild that joint for AEO. It's how ClerAEO structures its verdicts, but you can run the discipline with a spreadsheet — the tool automates the loop, it doesn't own the idea.",
      },
      { t: "h2", text: "Step 1: one change, declared out loud" },
      {
        t: "p",
        text: "The loop starts when you commit to a specific change with a ship date: rewrote the comparison page's opening to answer the query directly, propagated the canonical entity description to twelve directory listings, published the integration guide. The declaration matters because it defines the hypothesis — this change should affect these prompts — before the data arrives. Attribution decided after the fact always finds a flattering story.",
      },
      { t: "h2", text: "Step 2: scope the prompt set" },
      {
        t: "p",
        text: "Every change gets a blast radius. A rewritten comparison page should affect comparison prompts, not your whole footprint. Scoping does two jobs: it makes the verdict sensitive, because diffuse effects vanish when averaged across a hundred unrelated prompts, and it makes the verdict falsifiable, because you said in advance where the effect should appear. If the movement shows up everywhere except the scoped prompts, that's not a win — that's a coincidence wearing your badge.",
      },
      { t: "h2", text: "Step 3: sample through the window" },
      {
        t: "p",
        text: "From ship date to day 28, the scoped prompts get run repeatedly against each tracked engine — for us, ChatGPT and Claude live today, more rolling out. Repetition is the whole method: engines are stochastic, and a presence rate estimated from many samples is the only version of the number worth reading. To be explicit about cadence, this is scheduled sampling across the window, not daily refresh — we don't claim that, and for a 28-day judgment you don't need it.",
      },
      { t: "h2", text: "Step 4: the verdict, with a floor under it" },
      {
        t: "p",
        text: "At day 28, the window closes and the comparison is made: presence rate on the scoped prompts, before versus after, per engine. Three verdicts are possible — improved, declined, no change — and the no-change band is wide on purpose: under five percentage points of movement is reported as no change, full stop. About half the interesting information is in the non-wins. A no-change verdict on a tactic everyone swears by is worth more than a win, because it tells you where your next window shouldn't go.",
      },
      { t: "h2", text: "What the loop can't do" },
      {
        t: "ul",
        items: [
          "It can't isolate you from the world. If an engine ships a retrieval update mid-window, your verdict absorbs it. We flag known engine changes, but the window is not a laboratory.",
          "It can't judge slow-burn work fairly. Entity and training-data effects can outlast the window; a day-28 no change on that work means not yet visible, not useless.",
          "It can't survive overlapping changes. Ship three things into one window and you get one verdict about three causes. The discipline of one change per window is the price of learning anything.",
        ],
      },
      {
        t: "p",
        text: "The loop is slower than shipping constantly and narrating the dashboard. It's also the difference between an AEO program that compounds — each verdict pruning what doesn't work — and one that's a year of activity with a trend line nobody can explain.",
      },
    ],
  },
  {
    slug: "what-we-get-wrong-a-methodology-note-on-model-recalled-citations",
    title: "What we get wrong: a methodology note on model-recalled citations",
    tag: "PRODUCT",
    minutes: 7,
    date: "2026-08-01",
    excerpt:
      "Some of the citations in AI answers were never retrieved from anywhere — the model recalled them from training. A note on how this limits our measurement, and everyone else's.",
    answerFirst:
      "When an answer engine cites a source it actually fetched, that's an observed citation — verifiable against the page. When it names a source from training memory without retrieving it, that's a model-recalled citation: sometimes accurate, sometimes stale, sometimes invented. ClerAEO distinguishes the two where engine metadata allows and flags the rest as unverified, but no tool can fully separate them from outside the engine. This note documents where our measurement is solid, where it's inference, and what we refuse to claim.",
    keyTakeaways: [
      "Observed citations are pages the engine actually fetched and can be verified. Model-recalled references are named from training memory and may be stale or invented.",
      "The two look identical in the prose, which means any single blended visibility number mixes two populations that behave completely differently.",
      "Recall-anchored mentions make content fixes look weaker than they are, and prop up presence rates no current work is earning.",
      "Where engine metadata allows we separate the two; where it does not, we classify from answer signals and flag those references as unverified.",
      "What we refuse to claim: why a model recalled what it recalled, a schedule for fixing recalled answers, Google AI Overviews coverage, daily refresh, or lift multiples.",
    ],
    body: [
      {
        t: "p",
        text: "Every measurement product has a section of the methodology it would rather not write. This is ours. We think publishing it matters more in AEO than in most categories, because the discipline is young, the vendors are loud, and the failure mode — confident numbers built on unexamined assumptions — is the same one we criticize in others.",
      },
      { t: "h2", text: "Two kinds of citation, one kind of answer" },
      {
        t: "p",
        text: "When ChatGPT or Claude browses, retrieved URLs are part of the answer's visible apparatus: the engine fetched a page and points at it. Those observed citations are the solid ground — we can check that the page exists, mentions you, and says roughly what the answer attributes to it. But engines also produce answers without retrieval, from training memory, and those answers name sources too: a brand, a review site, according to industry analyses. These model-recalled references look identical to real citations in the prose. They may reflect a page that existed years ago, a page that says something different now, or nothing that ever existed.",
      },
      { t: "h2", text: "Why this matters for every visibility number you've seen" },
      {
        t: "p",
        text: "A tool counting mentions and citations across answers is silently mixing two populations: references anchored to live retrieval, which respond to page changes within weeks, and references anchored to training data, which respond slowly or not at all. Blend them and you get numbers that mislead in both directions — content fixes look weaker than they are, diluted by recall-based answers they can't touch, and stale recalled mentions of your brand prop up a presence rate that no current work is earning. Any vendor showing you one blended number has this problem, whether or not they mention it.",
      },
      { t: "h2", text: "What we actually do, and where it's inference" },
      {
        t: "ul",
        items: [
          "Where engine responses expose retrieval metadata, we separate observed citations from recalled references and verify observed ones against the live page. This is the reliable part.",
          "Where metadata is absent or ambiguous, we classify from answer signals — browsing indicators, citation structure. This is inference, it has an error rate, and those references are flagged unverified rather than folded into verified counts.",
          "Verdicts on content recommendations are weighted toward retrieval-backed prompts, since that's the loop a page fix can plausibly move within a 28-day window.",
          "This holds for the engines we track live — ChatGPT and Claude — with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. Each engine exposes different metadata, so classification confidence differs by engine, and we'd rather say so than average it away.",
        ],
      },
      { t: "h2", text: "What we refuse to claim" },
      {
        t: "p",
        text: "We can't tell you why a model recalled what it recalled — training data isn't inspectable from outside. We can't promise that fixing your pages fixes recalled answers on any schedule; training-side lag is real and we don't control it. We don't track Google AI Overviews, we don't refresh daily, and we don't publish lift multiples, because each of those claims would outrun what our measurement can support. When a movement is under five points at day 28, we say no change even when the story writes itself.",
      },
      { t: "h2", text: "Why publish this" },
      {
        t: "p",
        text: "Because the alternative is the industry default: precision theater, where every number arrives without confidence intervals or caveats and every case study finds a win. Our bet is that operators would rather have a smaller number they can defend in a budget meeting than a bigger one they can't. If reading our limits made you trust the rest of our numbers less, the methodology is working — that skepticism is the correct posture toward every AEO number, including ours.",
      },
    ],
  },
  {
    slug: "best-aeo-tools-2026",
    title: "The best AEO tools in 2026, compared",
    tag: "RESEARCH",
    minutes: 12,
    date: "2026-08-02",
    excerpt:
      "Twelve AEO and AI visibility tools, what each one is actually for, published pricing where it exists, and a real limitation for every single one — including ours.",
    answerFirst:
      "The AEO tool market splits three ways. Low-cost trackers answer are we mentioned — Otterly.AI from $29/mo, Rankscale from $20/mo. Enterprise visibility platforms go deep for large brands — Profound, Brandlight, Evertune, Scrunch AI, AthenaHQ. SEO suites bundle AI visibility into workflows you already run — Ahrefs Brand Radar at $398/mo, Semrush's AI Toolkit from roughly $99/mo. Pick by the question you need answered, not by feature count.",
    keyTakeaways: [
      "Three groups, three buying decisions: cheap trackers (Otterly.AI, Rankscale), enterprise platforms (Profound, Brandlight, Evertune, Scrunch AI, AthenaHQ), and SEO suites with AI visibility bundled in (Ahrefs Brand Radar, Semrush AI Toolkit).",
      "Published entry pricing as of July 2026 runs from $20/mo (Rankscale) to $398/mo (Ahrefs Brand Radar). Peec AI, Evertune, Brandlight and Writesonic publish no pricing at all for these products.",
      "Almost every tool in this category measures presence. Very few close the loop by tying a shipped change to a measured verdict — that is the gap ClerAEO AI is built for.",
      "We make one of the tools listed here. Our own entry states our limits: two engines live today, pricing on request, pre-launch with no published customer count.",
      "Where competitors beat us we say so — Otterly and Rankscale are cheaper to start, Profound, Brandlight and Evertune are deeper and far more proven at enterprise scale, and several tools track more engines than we do today.",
    ],
    body: [
      {
        t: "p",
        text: "Disclaimer, stated up front: pricing and features in this post come from public sources, verified July 2026, and are subject to change. Where a vendor does not publish pricing, we say so rather than guess. We build one of the tools reviewed here — ClerAEO AI — and its entry carries the same limitation treatment as everyone else's, including the parts that cost us the sale.",
      },
      { t: "h2", text: "How to read this list" },
      {
        t: "p",
        text: "AEO tools look interchangeable in a feature grid and are not interchangeable in practice, because they answer different questions. A tracker answers are we mentioned. An enterprise platform answers what do the models believe about our brand across markets and segments. An SEO suite add-on answers how does AI visibility sit next to everything else we already report. A fix-and-measure tool answers did the thing we shipped actually work. Buying the wrong shape is the most common and most expensive mistake in this category, and no amount of feature depth rescues it. Each entry below gives what the tool is, who it suits, what it does well, and one genuine limitation.",
      },
      { t: "h2", text: "ClerAEO AI" },
      {
        t: "p",
        text: "What it is: an AEO platform that tracks how answer engines describe your brand, issues specific recommendations, and then measures whether shipping them moved anything. Who it suits: teams who want a fix-and-measure loop rather than another dashboard. What it does well: attribution. Each recommendation opens a 28-day window scoped to the prompts it should affect, and closes with a measured verdict in percentage points — where movement under five points is reported as no change rather than dressed up as a win. No other tool in this list foregrounds measured outcomes that way. The limitations, plainly: ChatGPT and Claude are wired today, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out, so several tools here track more engines than we do. Pricing is quoted on request rather than published. And we are pre-launch, with no published customer count — if a long reference list is what makes you comfortable, buy one of the established platforms below.",
      },
      { t: "h2", text: "Profound" },
      {
        t: "p",
        text: "What it is: one of the most established AI visibility platforms, aimed at enterprise marketing teams. Who it suits: larger organisations with budget and someone whose job is to read the data. What it does well: depth and proof. It markets detailed analytics on the prompts and conversations behind AI answers, and alongside Brandlight and Evertune it has the enterprise feature set and customer base that we simply do not have yet. Published pricing as of July 2026 starts at $99/mo, though the enterprise tiers that carry the platform's real capability are quoted rather than listed. The limitation: the entry tier and the enterprise deployment are effectively different products, so the headline price tells you little about what you will pay. And depth only pays if someone owns the output — unowned, it becomes an expensive dashboard.",
      },
      { t: "h2", text: "Peec AI" },
      {
        t: "p",
        text: "What it is: a European AI visibility tracker that has grown quickly with agencies and in-house marketing teams. Who it suits: teams who want a fast, legible read on brand presence across engines without an enterprise implementation. What it does well: presentation and speed to value. It is one of the more approachable products in the category, with competitor comparison built into the core view, which is why agencies reach for it in client reporting. The limitation for buyers: Peec AI publishes tier names but not prices. If you are comparing five tools inside a week, an unpriced tier is a real friction, and you cannot size a budget without a sales conversation.",
      },
      { t: "h2", text: "Otterly.AI" },
      {
        t: "p",
        text: "What it is: one of the earliest and simplest AI search monitoring tools. Who it suits: small teams, solo consultants, and anyone who needs an answer to are we mentioned without a procurement cycle. What it does well: price and time to first number. Published pricing as of July 2026 starts at $29/mo — cheaper to start than we are, and we will not pretend that is not a real advantage for a small team testing whether any of this matters yet. The limitation: it is a monitor, not a workflow. It will tell you your presence rate moved. It will not scope a change, tell you what to fix first, or tell you whether your last change caused the movement.",
      },
      { t: "h2", text: "Scrunch AI" },
      {
        t: "p",
        text: "What it is: an enterprise platform focused on how AI agents and crawlers experience your website, alongside visibility tracking. Who it suits: larger brands treating AI agents as a channel with its own infrastructure requirements. What it does well: the agent-experience angle is genuinely differentiated. Most tools in this list look only at the answer; Scrunch also looks at what the fetcher sees when it arrives at your site, which is a real gap in the rest of the category. Published pricing as of July 2026 starts at $250/mo billed annually. The limitation: that floor and the enterprise orientation put it out of reach for small teams, and the agent-experience work pays off most once you already have a large site worth optimising for.",
      },
      { t: "h2", text: "AthenaHQ" },
      {
        t: "p",
        text: "What it is: a GEO platform combining visibility tracking with content recommendations. Who it suits: mid-market teams who want measurement and guidance in the same place. What it does well: it publishes a free tier, which is rarer in this category than it sounds, so you can see the product before you see a salesperson. Published pricing as of July 2026 puts the Starter plan at $295/mo above that free tier. The limitation: the gap between free and $295/mo is steep with little in between, so the trial is generous and the first real commitment is not a small one.",
      },
      { t: "h2", text: "Rankscale" },
      {
        t: "p",
        text: "What it is: an AI search visibility and audit tool. Who it suits: budget-conscious teams and consultants who want tracking plus a site-side audit without an enterprise contract. What it does well: price, straightforwardly. Published pricing as of July 2026 starts at $20/mo, the lowest entry point in this list, and it bundles auditing with tracking at that level. If cost is the binding constraint, Rankscale beats us and most of this list. The limitation: it is a young product from a small team, which means a fast-moving roadmap and less of the enterprise scaffolding — SSO, procurement paperwork, support commitments — that larger buyers need before they can sign anything.",
      },
      { t: "h2", text: "Evertune" },
      {
        t: "p",
        text: "What it is: a brand-analysis platform that studies how AI models represent brands at the model level, rather than only sampling individual prompts. Who it suits: enterprise brand and insights teams whose question is what do the models believe about us, not just where do we appear. What it does well: the model-level framing is a genuinely different and defensible question, and Evertune has the enterprise customer base to have tested it at scale. The limitation: Evertune publishes no public pricing, so budgeting requires a sales conversation. The model-level approach also assumes a brand large enough to have a model-level footprint worth analysing — early-stage companies will find less signal there.",
      },
      { t: "h2", text: "Brandlight" },
      {
        t: "p",
        text: "What it is: an enterprise AI visibility and brand-management platform. Who it suits: large brands with dedicated teams and an existing analytics stack to plug into. What it does well: enterprise depth and breadth of deployment. Alongside Profound and Evertune it sits at the end of the market with the most developed feature sets and the largest customer bases in the category — which, again, is a comparison we lose today. The limitation: no public pricing, and the enterprise orientation means onboarding is a project rather than a signup. If you want to be running by Thursday, this is the wrong shape of purchase.",
      },
      { t: "h2", text: "Ahrefs Brand Radar" },
      {
        t: "p",
        text: "What it is: Ahrefs' AI visibility feature, tracking brand mentions across AI answers inside the Ahrefs platform. Who it suits: teams already running Ahrefs for SEO. What it does well: it adds no new workflow. The data sits next to the rank tracking and backlink reports your team already opens every morning, backed by one of the largest web indexes in the industry. That bundling is an advantage no standalone tool can match, and it is the single most common reason teams never buy a dedicated AEO tool at all. Published pricing as of July 2026 is $398/mo. The limitation: it is a visibility view, not an AEO workflow — it will not scope a change, open an attribution window or issue a verdict — and the price only makes sense if you value the rest of Ahrefs alongside it.",
      },
      { t: "h2", text: "Semrush AI Toolkit" },
      {
        t: "p",
        text: "What it is: Semrush's AI visibility add-on for its existing SEO suite. Who it suits: existing Semrush customers who want AI visibility reporting in the account they already log into. What it does well: the same bundling advantage as Ahrefs, at a lower entry price. Published pricing as of July 2026 starts at roughly $99/mo as an add-on. For a team living in Semrush daily, that is a cheaper and lower-friction decision than adopting a standalone platform, and the suites genuinely win on adoption friction. The limitation: it is an add-on, so the real cost is the Semrush subscription plus the toolkit, and its depth is calibrated to reporting rather than to running a disciplined fix-and-measure programme.",
      },
      { t: "h2", text: "Writesonic" },
      {
        t: "p",
        text: "What it is: an AI content platform that has extended into AI search visibility tracking and GEO tooling. Who it suits: content teams who want generation and visibility monitoring behind one login. What it does well: the adjacency is real. If your bottleneck is producing the pages, having tracking attached to the tool that writes them removes a handoff and a second invoice. The limitation: Writesonic does not publish pricing for its AI visibility product, and the company's centre of gravity is still content generation, so buyers who want measurement rigour first should compare it directly against the dedicated trackers rather than assume parity.",
      },
      { t: "h2", text: "Others worth knowing about" },
      {
        t: "ul",
        items: [
          "Bluefish — an AI brand-visibility platform aimed at enterprise teams. Publishes no public pricing.",
          "Daydream — an AI-native marketing and search platform with visibility features. Publishes no public pricing.",
          "Goodie AI — a GEO and AI visibility platform. Publishes no public pricing.",
          "All three are worth a demo if you are already running an enterprise process, and all three require a sales conversation before you can size a budget.",
        ],
      },
      { t: "h2", text: "Which one should you actually buy" },
      {
        t: "ul",
        items: [
          "You need a first number this week on a small budget: Rankscale or Otterly.AI. Both start under $30/mo and neither will make you sit through a procurement cycle.",
          "You already pay for Ahrefs or Semrush: turn on their AI visibility feature first. The marginal cost is low and the workflow already exists — prove you need more before you buy more.",
          "You are an enterprise brand with a team to read the output: Profound, Brandlight or Evertune. Deeper, more proven, and priced accordingly.",
          "Your concern is how AI agents and crawlers experience your site, not just what the answers say: Scrunch AI.",
          "You want tracking and content guidance together with a free tier to test: AthenaHQ.",
          "Your actual problem is that nobody can say whether last quarter's AEO work did anything: that is the loop ClerAEO AI is built around — with two engines live today and pricing quoted on request.",
        ],
      },
      { t: "h2", text: "What none of these tools can do yet" },
      {
        t: "p",
        text: "No tool in this category can prove causation. You cannot run a randomised experiment on ChatGPT's answers, so every attribution claim — ours included — is windowed inference with an error rate. No tool can inspect training data, so nobody can tell you why a model recalled what it recalled. And every tool here samples a stochastic system, which means small movements are usually noise dressed as progress. Ask any vendor on this list what their threshold is for calling a change real. The ones without an answer are selling you a trend line, not a measurement.",
      },
    ],
    faqs: [
      {
        q: "What is the best AEO tool in 2026?",
        a: "There is no single best one, because the tools answer different questions. Rankscale and Otterly.AI are the cheapest way to get a first presence number. Profound, Brandlight and Evertune are the deepest for enterprise brands. Ahrefs Brand Radar and the Semrush AI Toolkit are the lowest-friction option if you already run those suites. ClerAEO AI is built for teams whose problem is proving whether a shipped change moved anything.",
      },
      {
        q: "How much do AEO tools cost?",
        a: "Published entry pricing as of July 2026 ranges from $20/mo for Rankscale and $29/mo for Otterly.AI, through $99/mo for Profound and roughly $99/mo for the Semrush AI Toolkit add-on, to $250/mo annually for Scrunch AI, $295/mo for AthenaHQ Starter and $398/mo for Ahrefs Brand Radar. Peec AI, Evertune, Brandlight, Bluefish, Writesonic, Daydream and Goodie AI publish no public pricing.",
      },
      {
        q: "Which AEO tools have a free tier?",
        a: "AthenaHQ publishes a free tier alongside its $295/mo Starter plan, which is unusual in this category. Most other vendors run trials or demos rather than a standing free tier, and several will not quote a price at all without a sales conversation.",
      },
      {
        q: "Do I need an AEO tool if I already use Ahrefs or Semrush?",
        a: "Start with what you already pay for. Ahrefs Brand Radar and the Semrush AI Toolkit put AI visibility next to the reports your team already reads, which beats a standalone tool on adoption friction. Move to a dedicated platform when you need something the suites do not do — deeper enterprise analysis, agent-experience testing, or tying a specific shipped change to a measured verdict.",
      },
    ],
  },
  {
    slug: "best-geo-tools-generative-engine-optimization",
    title: "Best GEO tools: what generative engine optimization software actually does",
    tag: "RESEARCH",
    minutes: 8,
    date: "2026-08-03",
    excerpt:
      "Before you compare GEO tools, understand what the category is mechanically doing. Almost all of them are built from the same four parts, and that is where the differences hide.",
    answerFirst:
      "GEO tools ask answer engines a fixed set of prompts on a schedule, sample each prompt repeatedly, then parse the answers for whether your brand appears, where, how it is described, and which sources were cited. Everything else — dashboards, scores, recommendations — is built on those four parts. Evaluate on engine coverage, sampling depth, prompt-set control and what happens after the measurement, not on feature lists.",
    keyTakeaways: [
      "Every GEO tool is built from the same four parts: a prompt set, a sampling schedule, engine connections, and an extraction layer that reads the answers.",
      "Differences between tools live in those parts — how many runs per prompt, which engines are live today, who controls the prompt set — not in the dashboard.",
      "GEO's evidence base is thin but real: the founding paper (arXiv:2311.09735) found citations, quotations and statistics lifted generative visibility by up to 40% on its benchmark.",
      "Ask every vendor which engines are live today versus on the roadmap. Roadmap coverage is the most common overstatement in the category.",
      "Measurement is the easy half. The hard half is what you do next, and most GEO tools stop at the chart.",
    ],
    body: [
      {
        t: "p",
        text: "Disclaimer: pricing and features referenced in this post come from public sources, verified July 2026, and are subject to change. We build a tool in this category (ClerAEO AI), which is disclosed wherever it is relevant below.",
      },
      { t: "h2", text: "What GEO actually means" },
      {
        t: "p",
        text: "Generative engine optimization got its name from a 2023 paper by researchers at Princeton, Georgia Tech, IIT Delhi and AI2 (arXiv:2311.09735, later published at KDD 2024). They tested nine content modifications and found the strongest — adding citations, quotations from sources, and statistics — lifted a page's visibility in generated answers by up to 40% on their benchmark. Two qualifiers get dropped constantly: up to is a ceiling rather than an average, and a benchmark is not a promise about your pages. That paper is the founding document of the discipline, and most GEO software is, in one way or another, an attempt to operationalise it.",
      },
      { t: "h2", text: "The four parts every GEO tool is built from" },
      {
        t: "ul",
        items: [
          "A prompt set: the fixed list of questions the tool will ask on your behalf. This is the denominator of every number the tool ever shows you.",
          "A sampling schedule: how many times each prompt is run, against each engine, per period. Answer engines are stochastic, so a single run is a coin flip and a rate built from single runs is a trend line made of dice.",
          "Engine connections: which answer engines the tool actually queries today. This is where marketing pages and reality diverge most often.",
          "An extraction layer: the parsing that turns prose into structured data — did the brand appear, where in the answer, how was it framed, which URLs were cited.",
        ],
      },
      {
        t: "p",
        text: "Everything a GEO tool sells you sits on top of those four parts. A beautiful dashboard built on two samples per prompt per week is worse than an ugly one built on twenty. When you evaluate tools, evaluate the parts.",
      },
      { t: "h2", text: "What to evaluate on" },
      {
        t: "p",
        text: "Engine coverage first, and specifically which engines are live today rather than announced. This is the most common overstatement in the category, ours included — ClerAEO tracks ChatGPT and Claude live, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out, and several competitors track more engines than we do right now. Second, sampling depth: ask for runs per prompt per period as a number. Third, prompt-set control: you should own the list, be able to fix it so numbers stay comparable over time, and be told when it changes. Fourth, what the tool measures beyond presence. A brand named first and recommended and a brand named fifth with a caveat attached both count as present, and only one of them is winning.",
      },
      { t: "h2", text: "Citation provenance: the question almost nobody asks" },
      {
        t: "p",
        text: "When an engine browses, it fetches pages and cites them — those citations are verifiable against the live page. When it answers from training memory, it still names sources, and those references look identical in the prose but may be stale, or may describe a page that no longer says what the answer claims. A tool that blends the two produces a number that mixes a population responding to your page fixes within weeks with one that responds over months or not at all. Ask any vendor how they distinguish the two. Most do not, and the honest ones will say so.",
      },
      { t: "h2", text: "Where GEO tools sit next to AEO tools and SEO suites" },
      {
        t: "ul",
        items: [
          "SEO suites (Ahrefs Brand Radar at $398/mo, Semrush AI Toolkit from roughly $99/mo, published pricing as of July 2026) add AI visibility to a workflow you already run. Lowest friction, least depth.",
          "Lightweight GEO trackers (Rankscale from $20/mo, Otterly.AI from $29/mo) give you a presence number fast and cheap. Cheaper to start than most of the category, including us.",
          "Enterprise platforms (Profound from $99/mo published, plus Brandlight and Evertune, which publish no public pricing) go deepest on analysis and have the largest customer bases in the category.",
          "Fix-and-measure tools close the loop from recommendation to measured verdict. That is the shape ClerAEO AI takes, with pricing quoted on request rather than published.",
        ],
      },
      { t: "h2", text: "What GEO software cannot do" },
      {
        t: "p",
        text: "It cannot prove causation — you cannot randomise ChatGPT's answers, so every attribution claim in this category is inference over a window. It cannot inspect training data, so no tool can tell you why a model believes what it believes about you. It cannot make small movements meaningful: if your presence rate goes from 42% to 45%, the most likely explanation is sampling variance, which is why our own verdicts report movement under five percentage points at day 28 as no change. And it cannot do the work. A GEO tool that hands you a chart and no next action has sold you a thermometer for the price of a treatment.",
      },
      {
        t: "p",
        text: "The practical shortlist rule: buy the cheapest tool that reliably answers your current question, use it until you outgrow the question, then move. Most teams buy for the question they expect to have in a year and never get there.",
      },
    ],
    faqs: [
      {
        q: "What is a GEO tool?",
        a: "Software that measures and improves how your content appears inside AI-generated answers. Mechanically, it runs a fixed prompt set against answer engines on a schedule, samples each prompt repeatedly, and parses the answers for brand presence, position, framing and citations. Some tools stop there; others add recommendations and measurement of whether those recommendations worked.",
      },
      {
        q: "Is GEO the same as AEO?",
        a: "GEO is narrower. It targets the citation: your content named as a source inside a generated answer. AEO is the wider discipline of managing how answer engines describe, rank and recommend your brand, including answers produced from training memory where no page is cited at all. In tooling the terms are used almost interchangeably, so read what a product measures rather than which acronym it markets under.",
      },
      {
        q: "Does GEO actually work?",
        a: "The founding research supports the direction. The GEO paper (arXiv:2311.09735) found that adding citations, quotations and statistics lifted visibility in generated answers by up to 40% on its benchmark. Treat that as a ceiling on a benchmark rather than a forecast for your site, and be sceptical of the more specific multipliers circulating in AEO content — most have no primary source.",
      },
    ],
  },
  {
    slug: "how-to-choose-an-ai-visibility-tool",
    title: "How to choose an AI visibility tool: an 8-point evaluation checklist",
    tag: "PLAYBOOK",
    minutes: 8,
    date: "2026-08-03",
    excerpt:
      "Eight things to check before you sign, and the exact questions to ask on the demo. Vendor-neutral, including the questions that are awkward for us to answer.",
    answerFirst:
      "Evaluate an AI visibility tool on eight points: engines live today, sampling depth, who controls the prompt set, what is measured beyond presence, citation provenance, attribution to shipped changes, where recommendations come from, and commercial transparency. Most demos showcase the dashboard, which is the least differentiated part of any of these products. Ask about the measurement underneath it instead.",
    keyTakeaways: [
      "Ask which engines are live today, not which are on the roadmap. Roadmap coverage is the most common overstatement in this category.",
      "Ask for runs per prompt per period as a number. A rate built from single runs is a trend line made of dice rolls.",
      "You should own the prompt set, be able to freeze it, and be told whenever it changes — otherwise your numbers are not comparable to themselves.",
      "Ask what threshold the tool uses to call a movement real. A vendor with no threshold is selling a trend line, not a measurement.",
      "Ask for the evidence behind one specific recommendation. If the answer is a statistic with no study behind it, discount the rest of the recommendations too.",
    ],
    body: [
      {
        t: "p",
        text: "This checklist is vendor-neutral and includes the questions that are uncomfortable for us. We build an AI visibility tool, and on several of these points a competitor will give you a better answer than we will. That is the point of a checklist — it should sort tools by fit, not by who wrote it.",
      },
      { t: "h2", text: "1. Which engines are live today" },
      {
        t: "p",
        text: "Every vendor in this category lists engines. Fewer distinguish between what is queried in production today and what is on the roadmap. Ask for the list of engines currently returning data on a paid account, and ask when each one went live. Then ask what happens to your historical numbers when a new engine is added — if the new engine is folded into a single blended score, your trend line breaks silently at the moment of the upgrade. Demo question: which engines return data on a paid account today, and are per-engine numbers reported separately or blended?",
      },
      { t: "h2", text: "2. How deeply each prompt is sampled" },
      {
        t: "p",
        text: "Answer engines are stochastic. The same prompt asked twice can produce different brands, different order, different citations. A visibility number is only an estimate of a rate, and the quality of that estimate depends entirely on how many samples sit behind it. Some tools run each prompt once per period and present the result as a measurement. Demo question: how many times is each prompt run against each engine per reporting period, and is that number the same on every plan tier?",
      },
      { t: "h2", text: "3. Who controls the prompt set" },
      {
        t: "p",
        text: "The prompt set is the denominator of everything. If the vendor generates it, changes it silently, or expands it as you upgrade, your numbers stop being comparable to your own history — and a score that rises because the question list got easier is worse than no score. Demo question: can I define and freeze the prompt set, will I be notified when it changes, and can I export the full list with the raw answers behind each number?",
      },
      { t: "h2", text: "4. What gets measured beyond presence" },
      {
        t: "p",
        text: "A brand named first and recommended, and a brand named fifth in a but-consider-alternatives clause, are both present. A presence-only tool scores them identically. At minimum you want position (where in the answer you appear, and how often you are the first mention) and framing (recommended, listed neutrally, or used as the unfavourable contrast). Demo question: show me two answers where we appear, one good and one bad, and show me how the product scores each differently.",
      },
      { t: "h2", text: "5. Citation provenance" },
      {
        t: "p",
        text: "Some citations are pages the engine actually fetched, verifiable against the live URL. Others are named from training memory and may be stale or wrong. They look identical in the prose. A tool blending them into one number is mixing a population that responds to your page fixes within weeks with one that responds over months or not at all. Demo question: how do you distinguish a retrieved citation from a model-recalled reference, and what do you do with the ones you cannot classify?",
      },
      { t: "h2", text: "6. Attribution: can it connect a change to a movement" },
      {
        t: "p",
        text: "This is the point where most tools in the category stop. A score that moves without an explanation cannot direct the next dollar, and teams reliably attribute rises to their own work and falls to the algorithm. Look for a structural link — a change declared with a ship date, a prompt set scoped to that change, a fixed window, and a verdict at the end. Demo question: when this number moves, how does the product tell me why, and can it attribute a movement to a specific change we shipped on a specific date?",
      },
      { t: "h2", text: "7. Where the recommendations come from" },
      {
        t: "p",
        text: "AEO advice is full of confident numbers with no source behind them — question-format headings doubling citations, schema types adding thirty percent. We have looked for primary sources for these and cannot find them. A recommendation engine that repeats folklore will fill your quarter with work that cannot pay off. Demo question: pick one recommendation the product would give us and show me the evidence behind it — a study, or a mechanism you can verify on our pages. If neither exists, why is it in the product?",
      },
      { t: "h2", text: "8. Commercial transparency and exit" },
      {
        t: "p",
        text: "Roughly half this category publishes no pricing at all. That is not disqualifying, but it changes your evaluation timeline, because every quote becomes a sales cycle. Published entry pricing as of July 2026 gives you anchors — Rankscale from $20/mo, Otterly.AI from $29/mo, Profound from $99/mo, the Semrush AI Toolkit add-on from roughly $99/mo, Scrunch AI from $250/mo annually, AthenaHQ Starter at $295/mo above a free tier, Ahrefs Brand Radar at $398/mo — while Peec AI, Evertune, Brandlight, Bluefish, Writesonic, Daydream and Goodie AI publish none. Pricing and features here are from public sources, verified July 2026, and subject to change. Demo question: what is the total first-year cost including any suite subscription required, what is the contract term, and can I export my full history if I leave?",
      },
      { t: "h2", text: "The one question that sorts the field fastest" },
      {
        t: "p",
        text: "Ask: what is your threshold for calling a movement real, and what does the product do when a change did not work? A vendor with a stated threshold has thought about sampling variance and has accepted the commercial cost of telling customers their last month achieved nothing. A vendor without one will show you a chart that always finds a story. For reference, our own answer is that movement under five percentage points at day 28 is reported as no change — which regularly means telling a customer their work did not move the number.",
      },
      {
        t: "p",
        text: "Run this checklist across three vendors and the shortlist usually collapses to one. Most of the differentiation in this category is in the measurement layer, and almost none of it is in the dashboard everyone leads the demo with.",
      },
    ],
    faqs: [
      {
        q: "What should I ask on an AI visibility tool demo?",
        a: "Which engines return data on a paid account today, how many times each prompt is sampled per period, whether you control and can freeze the prompt set, how position and framing are scored beyond simple presence, how retrieved citations are distinguished from model-recalled ones, how the tool attributes a movement to a shipped change, what evidence sits behind one specific recommendation, and what the total first-year cost and exit terms are.",
      },
      {
        q: "How much should an AI visibility tool cost?",
        a: "Published entry pricing as of July 2026 spans $20/mo to $398/mo depending on the shape of the product, and several vendors publish nothing. Budget by the question you need answered: a presence number costs tens of dollars a month, enterprise brand analysis costs a sales conversation, and the total first-year cost of a suite add-on includes the suite subscription itself.",
      },
      {
        q: "Do I need a dedicated AI visibility tool at all?",
        a: "Not always. If you already pay for an SEO suite with an AI visibility feature, start there and prove you have outgrown it. Buy a dedicated tool when you need something the suites do not do — per-engine depth, citation provenance, framing analysis, or attribution that ties a shipped change to a measured verdict.",
      },
    ],
  },
  {
    slug: "profound-vs-peec-vs-otterly-alternatives",
    title: "Profound vs Peec AI vs Otterly: which AI visibility tracker fits which team",
    tag: "TEARDOWN",
    minutes: 9,
    date: "2026-08-04",
    excerpt:
      "Three tools that appear on the same shortlist and are built for three different buyers. A head-to-head on price, depth, and the kind of team each one assumes you have.",
    answerFirst:
      "These three sit at different points on one axis: depth versus friction. Otterly.AI is the fastest and cheapest way to get a presence number, from $29/mo published. Peec AI is the mid-market pick with strong comparison views and agency-friendly reporting, but publishes no prices. Profound is the enterprise platform with the deepest analytics and largest customer base, from $99/mo published with real capability in quoted tiers.",
    keyTakeaways: [
      "The three tools are not really competitors — they are built for a solo consultant, a mid-market marketing team, and an enterprise organisation respectively.",
      "Published pricing as of July 2026: Otterly.AI from $29/mo, Profound from $99/mo. Peec AI publishes tier names but no prices.",
      "Profound wins on depth and proof: the deepest enterprise analytics and the largest customer base of the three, which is a comparison ClerAEO AI loses today too.",
      "Otterly wins on speed and cost. It will give you a first number before a Peec or Profound sales call is even scheduled.",
      "None of the three foregrounds a measured verdict on whether a change you shipped actually worked — that is the specific gap ClerAEO AI is built for, with two engines live today.",
    ],
    body: [
      {
        t: "p",
        text: "Disclaimer: pricing and features in this post come from public sources, verified July 2026, and are subject to change. We build a competing product, ClerAEO AI, and the section covering it states our limits alongside the comparison.",
      },
      {
        t: "p",
        text: "These three names land on the same shortlist constantly, which is a little odd, because they are built for three different buyers. Comparing them feature by feature produces a table that misleads. Comparing them by the team each one assumes you have produces a decision.",
      },
      { t: "h2", text: "Otterly.AI: the fastest first number" },
      {
        t: "p",
        text: "Otterly.AI is one of the earliest tools in the category and remains one of the simplest, which is its strength rather than a criticism. Published pricing as of July 2026 starts at $29/mo. You can be tracking prompts the same afternoon you decide to try, with no demo, no procurement and no implementation. For a solo consultant, a small marketing team, or anyone still testing whether AI visibility is a real problem for their brand, that combination is genuinely hard to beat — and it beats us on price and time-to-value plainly. The limitation is scope. Otterly monitors; it does not diagnose or prescribe. It will tell you your presence rate changed, and leave the questions of what to fix and whether your last fix caused the change entirely to you. Teams that outgrow it usually outgrow it for that reason, not because the monitoring stopped working.",
      },
      { t: "h2", text: "Peec AI: the mid-market and agency pick" },
      {
        t: "p",
        text: "Peec AI has grown fast with European agencies and in-house marketing teams, and the reason is legibility. Competitor comparison sits in the core view rather than in a corner of the product, the interface is clean enough to put in front of a client without a walkthrough, and the reporting is shaped for someone who has to explain the numbers to a stakeholder every month. If your job involves presenting AI visibility to people who do not work on it daily, that matters more than an extra analytics module. The limitation is commercial rather than technical: Peec AI publishes tier names but not prices. If you are running a fast evaluation across several tools, an unpriced product either drops off the list or extends your timeline by a sales cycle. That is a real cost, and it is the most common complaint we hear from buyers comparing this shortlist.",
      },
      { t: "h2", text: "Profound: the enterprise platform" },
      {
        t: "p",
        text: "Profound is the most established of the three and sits at the enterprise end of the market. It markets detailed analysis of the prompts and conversations behind AI answers, and along with Brandlight and Evertune it has the deepest feature set and the largest customer base in the category. Published pricing as of July 2026 starts at $99/mo, but the entry tier and the enterprise deployment are effectively different products — the capability that makes Profound the enterprise choice lives in quoted tiers. The limitation is the one that comes with every enterprise platform: it assumes a team. Depth of analysis only converts into decisions when somebody owns the output, has time to read it, and has the authority to act on it. Bought by a two-person marketing team, it becomes an expensive and rarely opened dashboard.",
      },
      { t: "h2", text: "Head to head on the axes that matter" },
      {
        t: "ul",
        items: [
          "Time to first number: Otterly.AI wins outright — same-day, no sales call. Peec AI and Profound both start with a conversation.",
          "Cost to start: Otterly.AI at $29/mo published, Profound at $99/mo published, Peec AI unknown because it publishes no prices.",
          "Analytical depth: Profound, clearly. Peec AI is deliberately mid-market. Otterly is deliberately shallow.",
          "Reporting to non-specialists: Peec AI, by design. This is what agencies buy it for.",
          "Enterprise scaffolding — procurement, security review, support commitments: Profound. Neither of the others is aiming at that buyer.",
          "Fix-and-measure attribution: none of the three foregrounds it. All three tell you where you stand; none makes a measured verdict on a shipped change the central object.",
        ],
      },
      { t: "h2", text: "Which fits which team" },
      {
        t: "ul",
        items: [
          "Solo consultant or small team testing the category: Otterly.AI. Spend $29 before you spend a quarter.",
          "Agency reporting to clients, or a marketing team that has to present monthly: Peec AI — budget a sales conversation into your timeline.",
          "Enterprise brand with an analyst who owns AI visibility as part of their job: Profound.",
          "Already deep in Ahrefs or Semrush: try their AI visibility features first, at $398/mo and roughly $99/mo respectively as of July 2026, before adding a fourth login.",
        ],
      },
      { t: "h2", text: "Where ClerAEO AI fits, and where it does not" },
      {
        t: "p",
        text: "Our honest position against this shortlist: we are not the cheapest, we are not the most proven, and we track fewer engines than several competitors today — ChatGPT and Claude are wired, with Perplexity, Gemini, Google AI Overviews, Google AI Mode and Copilot rolling out. Our pricing is quoted on request rather than published, which is the same friction we just criticised in Peec AI. We are pre-launch with no published customer count, so if a long reference list is your risk control, Profound is the correct choice and we would say so on a call. What we do differently is the loop after the measurement: each recommendation you ship opens a 28-day attribution window scoped to the prompts it should affect, and closes with a measured verdict in percentage points, where movement under five points is reported as no change rather than a small win. No competitor on this shortlist foregrounds measured outcomes that way. If your problem is that nobody in your company can say whether last quarter's AEO work did anything, that is the gap we are built for. If your problem is that you need a number by Friday for under fifty dollars, buy Otterly.",
      },
      { t: "h2", text: "The trap in all three" },
      {
        t: "p",
        text: "Every tool here will show you a number that moves. None of them can prove why it moved, because you cannot randomise an answer engine's outputs. Ask each vendor what threshold they use before calling a movement real — if your presence rate goes from 42% to 45%, the most likely explanation is sampling variance, not your work. A tool that celebrates that move is training your team to believe things that are not true, and it will do it politely, in a well-designed chart, every month.",
      },
    ],
    faqs: [
      {
        q: "Is Profound worth it compared to cheaper alternatives?",
        a: "It depends on whether you have someone to read the output. Profound has the deepest analytics and the largest customer base of this shortlist, and published pricing as of July 2026 starts at $99/mo with real enterprise capability in quoted tiers. For an enterprise brand with a dedicated analyst it is the strongest choice here. For a two-person marketing team, a $29/mo tracker answers the same first question at a fraction of the cost.",
      },
      {
        q: "What are the best Profound alternatives?",
        a: "Otterly.AI (from $29/mo) and Rankscale (from $20/mo) if cost and speed matter most. Peec AI if you need clean comparison reporting for clients or stakeholders, though it publishes no pricing. Brandlight and Evertune at the enterprise end, both also without public pricing. Ahrefs Brand Radar ($398/mo) or the Semrush AI Toolkit (from roughly $99/mo) if you would rather not add a standalone tool at all. Figures are published pricing as of July 2026.",
      },
      {
        q: "How much does Peec AI cost?",
        a: "Peec AI publishes tier names but not prices, so the only way to get a figure is to contact them. We will not estimate it. Build a sales conversation into your evaluation timeline if Peec is on your shortlist.",
      },
      {
        q: "Which AI visibility tool is best for a small team?",
        a: "Otterly.AI from $29/mo or Rankscale from $20/mo, both published pricing as of July 2026. Both give you a presence number without a procurement cycle, and both are cheaper to start than the enterprise platforms or than ClerAEO AI. Move up only when your question changes from are we mentioned to why did that number move.",
      },
    ],
  },
];
