import type { GlossaryTerm } from "./glossary-part1";

export const GLOSSARY_PART2: GlossaryTerm[] = [
  {
    slug: "retrieval",
    term: "Retrieval",
    short:
      "The step where an AI system fetches candidate documents or passages before generating an answer.",
    definition:
      "Retrieval is the step in an AI answer pipeline where the system fetches candidate documents, web pages, or passages from an external index before composing a response, rather than relying only on knowledge baked into the model during training. What gets retrieved sets the ceiling for what can be cited, paraphrased, or used to ground the answer that follows.",
    body: [
      "Most modern answer engines pair a large language model with a retrieval layer: the system reformulates the user’s question into one or more search queries, pulls back a ranked set of pages or passages from a web index, and feeds the top results into the model’s context window alongside the original prompt. Retrieval quality, not just model quality, shapes what the final answer can say.",
      "For brands, retrieval is the first gate a page must pass before it can influence an AI answer at all. In an Ahrefs study of 1.4 million ChatGPT prompts, roughly half of the URLs the model retrieved were never actually cited in the final answer, showing retrieval alone does not guarantee credit. A page that is retrieved but never cited still shaped the answer without producing a visible mention.",
    ],
    related: ["rag", "grounding", "answer-engine"],
    category: "Mechanics",
  },
  {
    slug: "grounding",
    term: "Grounding",
    short:
      "Anchoring a generated answer in retrieved or verifiable source material instead of the model’s memorized parameters.",
    definition:
      "Grounding is the practice of tying an AI-generated answer to specific, verifiable source material — retrieved documents, structured data, or citations — rather than letting the model rely solely on patterns memorized during training. Grounded answers can point to where a claim came from; ungrounded answers are generated purely from the model’s internal weights and may be outdated or inaccurate.",
    body: [
      "Grounding happens when a retrieval or tool-use step supplies the model with source text it can quote, summarize, or attribute, and the model is instructed to base its answer on that material rather than free-associating from training data. Search-integrated assistants, RAG pipelines, and browsing modes are all grounding mechanisms; a base model answering purely from memory is not grounded.",
      "Grounding matters for brand visibility because it is the mechanism that turns a web page into a citation. A well-grounded answer engine surfaces the actual source it drew from, giving a brand a name-check and sometimes a link; a poorly grounded one produces confident-sounding claims with no traceable origin, which is exactly where hallucination risk climbs.",
    ],
    related: ["retrieval", "rag", "hallucination"],
    category: "Mechanics",
  },
  {
    slug: "rag",
    term: "Retrieval-augmented generation (RAG)",
    short:
      "An architecture that retrieves external documents at query time and feeds them to a language model as context for its answer.",
    definition:
      "Retrieval-augmented generation (RAG) is an architecture that combines a search or retrieval step with a language model: instead of answering solely from training data, the system fetches relevant passages at query time and inserts them into the prompt so the model can generate a response grounded in current, specific source material. Most AI search and answer products use some form of RAG.",
    body: [
      "A typical RAG pipeline embeds the user’s query, searches a vector or web index for matching passages, ranks and trims the results to fit a context window, and passes them to the model along with instructions to answer using that material. This lets systems answer questions about events or pages published after training cutoff, and lets them cite sources directly.",
      "For AEO, RAG is why individual pages can influence individual answers in real time: a page indexed and retrieved during RAG can be summarized, quoted, or linked within seconds of publication, without waiting for a model retrain. It also means visibility is volatile — the same query can retrieve different passages, and therefore produce different citations, from one session to the next.",
    ],
    related: ["retrieval", "grounding", "prompt-fan-out"],
    category: "Mechanics",
  },
  {
    slug: "prompt-fan-out",
    term: "Prompt fan-out",
    short:
      "One user query expanding into multiple retrieval searches or sub-queries behind the scenes before the answer is composed.",
    definition:
      "Prompt fan-out is when an answer engine expands a single user question into several retrieval queries or sub-questions run in parallel, then merges the results into one response. A question about the best tools in a category might fan out into searches for reviews, pricing pages, and comparison articles, each pulling in different sources that shape the final answer.",
    body: [
      "Fan-out happens because a single search query rarely surfaces everything a comprehensive answer needs, so the system decomposes the prompt — by facet, subtopic, or intent — and issues several retrieval calls, sometimes against different indexes or tools, before synthesizing one reply. The user sees a single coherent answer; underneath, multiple searches ran to produce it.",
      "Fan-out matters for AEO because it multiplies the number of queries a brand needs to be competitive on: ranking for the literal phrase a user typed is not enough if the system also fans out to comparison, pricing, or review-style sub-queries where a competitor’s content is stronger. Tracking visibility for only the headline prompt misses where fan-out actually decides the answer.",
    ],
    related: ["retrieval", "share-of-voice-ai-search", "answer-position"],
    category: "Mechanics",
  },
  {
    slug: "hallucination",
    term: "Hallucination",
    short:
      "When an AI answer states something false or unsupported with the same confidence as a verified fact.",
    definition:
      "Hallucination is when a language model generates information that is false, fabricated, or unsupported by any retrieved source, but presents it with the same fluency and confidence as accurate content. It can range from a wrong statistic to an invented product feature or a citation to a source that never actually said what the model claims it said.",
    body: [
      "Hallucinations arise because language models generate the statistically likely next words, not verified facts; without strong grounding in retrieved source material, a model can fill gaps with plausible-sounding but invented details, including misattributed quotes, wrong dates, or product claims no source ever made. Retrieval reduces hallucination risk but does not eliminate it entirely.",
      "For brands, hallucination cuts both ways: an engine might understate a real capability, overstate a limitation, or attribute a competitor’s feature to the wrong company, all without malice. Monitoring what answer engines actually say about a brand is the only way to catch these errors, since they occur silently and can persist across many user sessions before anyone notices.",
    ],
    related: ["grounding", "model-recalled-citation", "entity-consistency"],
    category: "Mechanics",
  },
  {
    slug: "model-recalled-citation",
    term: "Model-recalled citation",
    short:
      "A source a model names from memory when answering, not necessarily a page it retrieved and read in that session.",
    definition:
      "A model-recalled citation is a source name, URL, or publication that a language model mentions or attributes a claim to based on patterns learned during training, rather than a page it actually retrieved and read while answering. It looks identical to a citation from live retrieval in the output text, but nothing was fetched in that session — the model is recalling, not reading.",
    body: [
      "Tools that query a model directly through an API, without a browsing or search step attached, can only observe what the model says, not what it retrieved, because nothing was retrieved. Any source names in that output are model-recalled: plausible, sometimes accurate, but drawn from training-data patterns rather than a verified fetch of the current page.",
      "This is a real measurement limitation, and ClerAEO AI reports it openly rather than blurring the line: API-only queries surface model-recalled citations, while browsing-enabled or search-integrated modes reflect observed retrieval. The two are not interchangeable evidence of visibility, and any AEO tool that treats them as identical is overstating what it actually measured.",
    ],
    related: ["grounding", "retrieval", "hallucination"],
    category: "Mechanics",
  },
  {
    slug: "entity-consistency",
    term: "Entity consistency",
    short:
      "Whether a brand’s name, category, and attributes are described the same way across different AI answers and engines.",
    definition:
      "Entity consistency is the degree to which a brand’s name, category, founding facts, product scope, and other core attributes are described the same way across different queries, sessions, and answer engines. Low consistency means users encounter conflicting descriptions of the same company depending on which AI they ask or how they phrase the question, which erodes trust and dilutes positioning.",
    body: [
      "Answer engines assemble descriptions from whatever sources they retrieve or recall for a given query, so a brand with fragmented, outdated, or conflicting information across the web — old press mentions, an unmaintained wiki entry, a stale directory listing — can end up described inconsistently even though the underlying company has not changed. Consistency is a function of the source material, not the model.",
      "Improving entity consistency generally means auditing what authoritative third-party sources say about a brand and correcting the outdated or contradictory ones, since answer engines have no single canonical profile to draw from otherwise. It matters most for category definition and positioning claims, where a wrong description can steer a user toward a competitor framed more clearly.",
    ],
    related: ["answer-engine", "hallucination", "visibility-score"],
    category: "Mechanics",
  },
  {
    slug: "llms-txt",
    term: "llms.txt",
    short:
      "A proposed root-level text file that lists a site’s key pages for AI systems to read, similar in spirit to robots.txt.",
    definition:
      "llms.txt is a proposed convention, not a formal web standard, where a site publishes a plain-text file at its root listing key pages, summaries, and links intended to help AI systems understand its content quickly. It is modeled loosely on robots.txt but has no enforcement mechanism and no guarantee that any given crawler or model actually reads it.",
    body: [
      "The file typically lives at /llms.txt, uses simple markdown-style headers and links, and is meant to give an AI system a curated, low-noise entry point to a site’s most important content instead of forcing it to crawl and parse full HTML pages. No major AI company has publicly confirmed that its systems read the file at all.",
      "Independent testing to date has found no measured citation lift from adding an llms.txt file, and adoption sits at roughly five to ten percent of top sites. Publishing one is best understood as a forward-compatibility bet rather than a proven visibility lever: low cost to add, unproven return, worth revisiting as adoption and crawler support evolve rather than treated as a solved tactic today.",
    ],
    related: ["ai-crawler", "schema-markup-for-ai", "retrieval"],
    category: "Technical",
  },
  {
    slug: "ai-crawler",
    term: "AI crawler",
    short:
      "An automated bot that fetches web pages on behalf of an AI company, for either training data collection or live retrieval.",
    definition:
      "An AI crawler is an automated bot operated by an AI company that fetches web pages, either to collect training data or to retrieve current content in response to a live user query. Different crawlers serve different purposes, and a site can often allow or block each one independently through robots.txt, which makes crawler management a real visibility lever.",
    body: [
      "Training crawlers, like OpenAI’s GPTBot and the Common Crawl-affiliated CCBot, harvest pages to build or update model weights and run on their own schedule, unrelated to any specific user query. Retrieval crawlers, like OAI-SearchBot and the ChatGPT-User agent, Anthropic’s ClaudeBot and Claude-SearchBot, and PerplexityBot, fetch pages in real time to ground a specific answer, often within seconds of a user asking.",
      "Sites increasingly split the decision: block training crawlers to keep content out of future model weights, while allowing retrieval crawlers so pages remain eligible for citation in live answers. This trade-off is enforceable per-bot in robots.txt, but it requires knowing which user-agent strings correspond to which purpose, since a blanket disallow rule blocks both indiscriminately.",
    ],
    related: ["retrieval", "llms-txt", "rag"],
    category: "Technical",
  },
  {
    slug: "schema-markup-for-ai",
    term: "Schema markup for AI",
    short:
      "Structured data (schema.org markup) that gives answer engines explicit, machine-readable facts about a page instead of requiring inference.",
    definition:
      "Schema markup for AI refers to structured data, typically schema.org vocabulary embedded as JSON-LD, that states facts about a page’s content explicitly, such as organization details, product attributes, or article authorship, rather than leaving an AI system to infer them from unstructured prose. It does not guarantee citation, but it removes ambiguity for systems that do parse it.",
    body: [
      "Structured data was originally built for search engine rich results, and answer engines inherit some of that same parsing infrastructure, so marking up entities, products, organizations, and authorship in JSON-LD gives retrieval and extraction systems a clean, unambiguous fact to pull instead of requiring them to correctly parse and interpret free-form paragraph text.",
      "Schema markup should be treated as a clarity aid, not a ranking or citation guarantee: no controlled study has shown a specific schema type reliably increasing AI citations, and claims of fixed percentage lifts from any single markup type should be treated skeptically. Its value is reducing misinterpretation risk for the systems that do read it, not manufacturing visibility on its own.",
    ],
    related: ["retrieval", "entity-consistency", "ai-crawler"],
    category: "Technical",
  },
  {
    slug: "ai-overviews",
    term: "AI Overviews",
    short:
      "Google’s AI-generated summary shown above traditional search results for eligible queries, citing a handful of source links.",
    definition:
      "AI Overviews is Google’s feature that generates an AI-written summary above traditional organic results for eligible search queries, synthesizing information from multiple web sources and displaying a small set of citation links alongside it. It appears only for some queries, varies by user and region, and is distinct from Google’s separate AI Mode conversational search experience.",
    body: [
      "The feature draws on Google’s search index and ranking signals combined with a generative model to produce a synthesized answer, then surfaces a limited set of linked sources beneath or beside it. Whether it appears at all depends on query type, with informational and comparison queries triggering it more often than navigational or transactional ones.",
      "AI Overviews sits within the broader shift toward answer-first search interfaces, alongside AI Mode and chat-based assistants, and is one of several surfaces where a page can be summarized or cited without a traditional click-through. It is a distinct product from third-party AI answer engines and chat assistants, with its own eligibility rules and citation behavior.",
    ],
    related: ["answer-engine", "retrieval", "citation-share"],
    category: "Technical",
  },
];
