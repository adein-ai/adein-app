import assert from "node:assert/strict";
import { test } from "node:test";
import { fallbackDraft, parseStructured, renderStructured } from "./structured";
import { readableSlug } from "@/lib/opportunities/cited-pages";

const facts = [
  { key: "free", fact: "", category: "pricing", sourceUrl: "https://acme.example/features", sourceQuote: "250 free responses a month", confirmedBy: "site" },
] as never[];

const card = (extra: Record<string, unknown> = {}) =>
  ({
    gapType: "work",
    dedupKey: "work:improve:/blog/x",
    recType: "content_gap",
    title: "Improve /blog/x",
    recommendation: "1 change",
    whyThisExists: "On 3 prompts AI names Typeform (4), SurveyMonkey (2) instead of you.",
    displayPriority: "Critical",
    actionLabel: "On-site improvement",
    affectedPrompts: ["Which survey tools offer a free plan?", "best survey tool"],
    evidence: [{ prompt: "Which survey tools offer a free plan?", platform: "chatgpt, perplexity" }],
    grounding: { changes: ["Answer the question in the first two sentences"], matchedUrls: ["https://acme.example/blog/x"], earlySignal: null, checkpointDays: 28 },
    ...extra,
  }) as never;

const good = JSON.stringify({
  headline: "Strengthen the opening of your comparison",
  currentState: ['The opening defines terms and does not name Acme.'],
  changes: ["Answer the primary query in the first one or two sentences and name Acme."],
  primaryQuery: "which survey tools offer a free plan",
  structure: ["Direct answer: one or two sentences.", "Supporting evidence: one or two facts."],
  factKeys: ["free", "made_up"],
  retain: ["The visible review date"],
  confirm: [],
});

test("parseStructured: real buyer query, known facts only, change count enforced", () => {
  const { draft, problems } = parseStructured(good, card(), facts);
  assert.deepEqual(problems, []);
  assert.equal(draft!.primaryQuery, "Which survey tools offer a free plan?");
  assert.deepEqual(draft!.factKeys, ["free"]);
  const two = parseStructured(good, card({ grounding: { changes: ["a", "b"], matchedUrls: [] } }), facts);
  assert.match(two.problems.join(" "), /exactly 2 entries/);
  assert.match(parseStructured("Sure, here is the brief.", card(), facts).problems.join(" "), /JSON only/);
  const many = card({ affectedPrompts: ["q1", "q2", "q3", "q4", "q5", "q6 minor"] });
  assert.equal(parseStructured(good.replace("which survey tools offer a free plan", "q6 minor"), many, facts).draft!.primaryQuery, "q1");
});

test("parseStructured: a conditional change must keep its condition", () => {
  const conditional = card({ dedupKey: "work:claim:/p:x", grounding: { changes: ["If /p suits oily skin, say so in the title"], matchedUrls: [] } });
  const dropped = good.replace("Answer the primary query in the first one or two sentences and name Acme.", "Say it suits oily skin in the title.");
  assert.match(parseStructured(dropped, conditional, facts).problems.join(" "), /condition/);
});

test("renderStructured: fixed sections, real page, sourced facts, no dashes, no promise", () => {
  const { draft } = parseStructured(good.replace("comparison", "comparison — now"), card(), facts);
  const text = renderStructured(draft!, card(), "Acme", facts, []);
  for (const label of ["Recommendation:", "Visibility gap", "Target page\nhttps://acme.example/blog/x", "Current state", "Recommended change", "Primary buyer query", "Recommended structure", "Verified facts available for use", "Retain", "Avoid", "Success measure"]) {
    assert.ok(text.includes(label), label);
  }
  assert.match(text, /250 free responses a month \(source: acme\.example\/features\)/);
  assert.match(text, /ChatGPT and Perplexity recommend Typeform and SurveyMonkey/);
  assert.doesNotMatch(text, /[–—]/);
  assert.doesNotMatch(text, /will (increase|get you|guarantee)/i);
});

test("renderStructured: early signals, comparisons and missing facts are explicit", () => {
  const early = card({ dedupKey: "work:create:comparison:a+b", grounding: { changes: ["State at the top that you make one of the products listed"], matchedUrls: [], earlySignal: "Seen on 1 prompt so far." } });
  const text = renderStructured(fallbackDraft(early, []), early, "Acme", [], []);
  assert.match(text, /Priority: Critical · On-site improvement\n/);
  assert.match(text, /Early signal\nSeen on 1 prompt so far\./);
  assert.match(text, /Disclosure: state at the top that Acme makes one of the products compared/);
  assert.match(text, /No verified product facts on record/);
  assert.match(text, /A new page on your site/);
});

test("renderStructured: a card with no buyer queries makes no visibility or measurement claim", () => {
  const legacy = card({ dedupKey: "schema:/x", gapType: "schema", affectedPrompts: [], evidence: [], grounding: null, recommendation: "Add Product schema to /x" });
  const text = renderStructured(fallbackDraft(legacy, []), legacy, "Acme", [], []);
  assert.doesNotMatch(text, /Visibility gap|Success measure|0 tracked/);
  assert.match(text, /Recommended change\nAdd Product schema to \/x/);
});

test("renderStructured: a listing card names its rivals and never claims the brand's own page was checked", () => {
  const listing = card({
    dedupKey: "citedpage:earned:learn.g2.com",
    gapType: "citation",
    whyThisExists: "learn.g2.com is cited in 9 AI answers across 7 of your prompts where Qualtrics, SurveyMonkey appear and you do not.",
    grounding: { changes: [], matchedUrls: [], placementUrls: ["https://learn.g2.com/best-survey-tools"] },
  });
  const text = renderStructured(fallbackDraft(listing, []), listing, "Acme", [], []);
  assert.match(text, /recommend Qualtrics and SurveyMonkey/);
  assert.doesNotMatch(text, /other brands|your live page/);
});

test("readableSlug: a search results URL reads as its search term", () => {
  assert.equal(readableSlug("https://amazon.in/depigmentation-serum/s?k=depigmentation+serum"), "depigmentation serum");
});

test("parseStructured: JSON followed by prose with a brace still parses", () => {
  const { draft } = parseStructured(`${good}\nNote: {done}`, card(), facts);
  assert.ok(draft);
});
