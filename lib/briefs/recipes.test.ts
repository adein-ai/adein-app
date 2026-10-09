import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBriefPages } from "./pages";
import { dedupeNames, draftBrief, finalBriefText, parseCardReview, removeBadFactSentences, renderBriefWithEvidence } from "./generator";
import { pasteReadyCopyIssues, taggedNumberMismatches, untaggedProductClaims } from "../opportunities/grounding/validate";
import { briefKind, cardMismatches, closingLine, frameBrief, lengthNote, numberedItems } from "./recipes";
import { pasteReadyPassages } from "./presentation";

const card = (dedupKey: string, changes: string[], extra: Record<string, unknown> = {}) =>
  ({
    gapType: dedupKey.startsWith("work:") ? "work" : "citation",
    dedupKey,
    recType: "content_gap",
    affectedPrompts: ["best survey tools for market research"],
    grounding: { changes, earlySignal: null },
    ...extra,
  }) as never;

test("briefKind: every V2 card type gets its own recipe", () => {
  const kinds = [
    ["work:improve:/pricing", "improve"],
    ["work:create:category:oily", "create"],
    ["work:create:brand_list:general", "comparison"],
    ["work:create:comparison:a+b", "comparison"],
    ["work:gap:product:eye+serum", "product_gap"],
    ["work:choose:product:serum", "pick_page"],
    ["work:claim:/products/x:product:oily", "conditional_claim"],
    ["citedpage:earned:g2.com", "get_listed"],
    ["citedpage:listing:nykaa.com", "retail_listing"],
    ["citedpage:community:reddit.com", "community"],
    ["schema:/x", "legacy"],
  ] as const;
  for (const [key, kind] of kinds) assert.equal(briefKind({ gapType: key.startsWith("work:") ? "work" : "citation", dedupKey: key }), kind, key);
});

test("numberedItems: joins wrapped lines and stops at a blank line", () => {
  assert.deepEqual(numberedItems("Intro.\n1. First\n   more\n2) Second\n\nClosing."), ["First more", "Second"]);
});

test("semantic card review parsing fails closed", () => {
  assert.deepEqual(parseCardReview('{"ok":true,"issues":[]}'), []);
  assert.deepEqual(parseCardReview('{"ok":false,"issues":["adds navigation work"]}'), ["adds navigation work"]);
  assert.match(parseCardReview("not json")[0], /valid JSON/);
  assert.match(parseCardReview('{"ok":true,"issues":["contradiction"]}')[0], /invalid result/);
});

test("exact quoted buyer questions are exempt without exempting adjacent claims", () => {
  const question = "Which survey tools are suitable for early-stage product teams?";
  for (const quote of [`"${question}"`, `“${question}”`]) {
    assert.deepEqual(untaggedProductClaims(`Buyers ask ${quote}.`, "Onlinesurvey.ai", [question]), []);
    assert.equal(untaggedProductClaims(`Buyers ask ${quote}, and Onlinesurvey.ai is suitable for early-stage teams.`, "Onlinesurvey.ai", [question]).length, 1);
  }
  assert.equal(untaggedProductClaims(`"${question}"`, "Onlinesurvey.ai", []).length, 1);
  assert.equal(untaggedProductClaims(question, "Onlinesurvey.ai", [question]).length, 1);
});

test("a correct number with the wrong existing fact is rejected", () => {
  const quotes = new Map([["count", "13 logic tools"], ["all", "Every logic tool is available on every plan"]]);
  assert.equal(taggedNumberMismatches("13 logic tools [fact:all]", quotes).length, 1);
  assert.equal(taggedNumberMismatches("13 logic tools. [fact:all]", quotes).length, 1);
  assert.deepEqual(untaggedProductClaims("Onlinesurvey.ai supports 13 logic tools. [fact:count]", "Onlinesurvey.ai"), []);
  assert.deepEqual(taggedNumberMismatches("13 logic tools [fact:count], available on every plan [fact:all]", quotes), []);
  assert.deepEqual(pasteReadyPassages("Paste-ready copy:\nDo not publish until verified."), []);
});

test("comparison copy label preserves the mandatory ownership disclosure", () => {
  const c = card("work:create:brand_list:general", []);
  assert.deepEqual(cardMismatches('Buyers ask "best survey tools for market research".\nPaste-ready copy: "Disclosure: Glowco makes one of the products compared here."', c, "Glowco"), []);
});

test("grouped tags are rendered consistently and placeholders cannot be copied as ready", () => {
  const facts = ["a", "b"].map((key) => ({ key, fact: key, category: "feature" as const, sourceQuote: key, sourceUrl: "https://example.com", confirmedBy: "site" as const }));
  for (const tag of ["[fact:a, fact:b]", "[fact:a, b]", "[ fact: a ]"]) {
    const output = renderBriefWithEvidence(`Paste-ready copy: Claim ${tag}`, facts);
    assert.doesNotMatch(output, /\[\s*fact:/i);
    assert.match(output, /Exact source text/);
  }
  assert.deepEqual(pasteReadyPassages("Paste-ready copy: Brand offers [YOUR PROOF POINT HERE]."), []);
});

test("positioning and quality claims require facts, not only feature claims", () => {
  const draft = 'Paste-ready copy: "Onlinesurvey.ai is built for product, research, and growth teams doing rigorous work."';
  assert.deepEqual(untaggedProductClaims(draft, "Onlinesurvey.ai"), [draft]);
});

test("fact tags are removed from paste-ready copy and evidence is rendered separately", () => {
  const fact = {
    key: "free_responses",
    fact: "250 free responses a month",
    category: "limit" as const,
    sourceUrl: "https://onlinesurvey.ai/pricing",
    sourceQuote: "250 free responses a month",
    confirmedBy: "site" as const,
  };
  const rendered = renderBriefWithEvidence(
    'Paste-ready copy: "Onlinesurvey.ai supports 250 free responses a month." [fact:free_responses]',
    [fact]
  );
  assert.match(rendered, /Paste-ready copy: "Onlinesurvey\.ai supports 250 free responses a month\."/);
  assert.doesNotMatch(rendered.split("Evidence for the copy above")[0], /source:|\[fact:/i);
  assert.match(rendered, /Exact source text: "250 free responses a month"/);
  assert.match(rendered, /Source: https:\/\/onlinesurvey\.ai\/pricing/);
});

test("paste-ready copy extraction never includes evidence annotations", () => {
  assert.deepEqual(
    pasteReadyPassages('Paste-ready copy: "250 free responses a month."\n\nEvidence for the copy above\nSource: https://example.com'),
    ["250 free responses a month."]
  );
  assert.deepEqual(pasteReadyPassages("Paste-ready copy: Claim (source: https://example.com)"), []);
  assert.deepEqual(pasteReadyPassages("Paste-ready copy: Claim [fact:claim]"), []);
});

test("semantic fact review receives exact quotes and rejects broader plan wording", async () => {
  const filler = Array.from({ length: 130 }, () => "detail").join(" ");
  const broad = `Buyers ask "best survey tools for market research".\n1. Name the response allowance in the opening.\nPaste-ready copy: "On its free plan, Onlinesurvey.ai offers 250 responses a month." [fact:free_responses]\n${filler}`;
  const corrected = broad.replace("On its free plan, Onlinesurvey.ai offers 250 responses a month.", "Onlinesurvey.ai supports 250 free responses a month.");
  const calls: Array<{ prompt: string; system?: string }> = [];
  await draftBrief({
    user: "Write the brief.",
    cap: 900,
    activeKeys: new Set(["free_responses"]),
    brandName: "Onlinesurvey.ai",
    opportunity: card("work:improve:/pricing", ["Name the response allowance in the opening"]) as never,
    facts: [{ key: "free_responses", fact: "250 free responses a month", category: "limit", sourceUrl: "https://onlinesurvey.ai/pricing", sourceQuote: "250 free responses a month", confirmedBy: "site" }],
    call: async (prompt, _maxTokens, _temperature, system) => {
      calls.push({ prompt, system });
      if (calls.length === 1) return { text: broad, stopReason: "end_turn" };
      if (calls.length === 2) {
        assert.match(prompt, /"exactSourceQuote":"250 free responses a month"/);
        return { text: '{"ok":false,"issues":["The phrase on its free plan is broader than the exact fact."]}', stopReason: "end_turn" };
      }
      if (calls.length === 3) return { text: corrected, stopReason: "end_turn" };
      return { text: '{"ok":true,"issues":[]}', stopReason: "end_turn" };
    },
  });
  assert.match(calls[2].prompt, /broader than the exact fact/);
});

test("draftBrief feeds semantic-review issues into the corrective retry", async () => {
  const filler = Array.from({ length: 145 }, () => "detail").join(" ");
  const draft = `Buyers ask "best survey tools for market research".\n1. Name market research in the H1. ${filler}\nMake this one verified change.`;
  const calls: Array<{ prompt: string; system?: string }> = [];
  const result = await draftBrief({
    user: "Write the brief.",
    cap: 900,
    activeKeys: new Set(),
    brandName: "Glowco",
    opportunity: card("work:improve:/survey", ["Name market research in the H1"]) as never,
    call: async (prompt, _maxTokens, _temperature, system) => {
      calls.push({ prompt, system });
      if (calls.length === 1) return { text: draft, stopReason: "end_turn" };
      if (calls.length === 2) return { text: '{"ok":false,"issues":["adds navigation work"]}', stopReason: "end_turn" };
      if (calls.length === 3) return { text: draft, stopReason: "end_turn" };
      return { text: '{"ok":true,"issues":[]}', stopReason: "end_turn" };
    },
  });
  assert.equal(result.retries, 1);
  assert.match(calls[2].prompt, /adds navigation work/);
  assert.ok(calls[1].system?.includes("strict scope and factual-entailment reviewer"));
  assert.ok(calls[3].system?.includes("strict scope and factual-entailment reviewer"));
});

test("loadBriefPages: affectedUrl remains available when stored grounding lists are incomplete", async () => {
  const emptyDeps = {
    loadInventory: async () => null,
    loadCited: async () => [],
  };
  const own = await loadBriefPages(
    { affectedUrl: "https://brand.test/product", gapType: "work", grounding: { mode: "improve", matchedUrls: [] } } as never,
    emptyDeps
  );
  assert.deepEqual(own.map((p) => [p.role, p.url]), [["target", "https://brand.test/product"]]);

  const placement = await loadBriefPages(
    { affectedUrl: "https://publisher.test/list", gapType: "citation", grounding: { placementUrls: [] } } as never,
    emptyDeps
  );
  assert.deepEqual(placement.map((p) => [p.role, p.url]), [["placement", "https://publisher.test/list"]]);
});

const GOOD_IMPROVE = `On 3 buyer prompts such as "best survey tools for market research", ChatGPT names Typeform instead of Onlinesurvey.ai.
1. Name the use case in the H1 "Survey software", changing it to "Survey software for market research".
2. Add a visible Last updated date under the H1.
Change nothing else until AI answers are re-measured.`;

test("cardMismatches: a draft that follows the card passes", () => {
  const c = card("work:improve:/survey", ["Name market research in the H1", "Add a visible 'Last updated' date"]);
  assert.deepEqual(cardMismatches(GOOD_IMPROVE, c, "Onlinesurvey.ai"), []);
});

test("cardMismatches: blocks only reliable structure (step count, one list, condition, disclosure, dashes)", () => {
  const c = card("work:improve:/survey", ["Name market research in the H1", "Add a visible 'Last updated' date"]);
  const bad = `Survey tools matter — a lot.
1. Name market research in the H1.
2. Add a Last updated date.
3. Add an FAQ section.`;
  const issues = cardMismatches(bad, c, "Onlinesurvey.ai").join(" | ");
  assert.match(issues, /exactly 2 items/);
  assert.match(issues, /em dash/);
  // Scope and wording are the reviewer's job, not word matching.
  assert.deepEqual(cardMismatches("Intro.\n1. Do not name market research in the H1; omit the FAQ.\n2. Add a date.", c, "Glowco"), []);

  const claim = card("work:claim:/p:product:oily", ["If /p suits oily skin, say so in the title"]);
  assert.match(cardMismatches("1. Say it suits oily skin in the title.", claim, "Glowco").join(" "), /Only if/);
  assert.deepEqual(cardMismatches("1. Only if /p suits oily skin, say so in the title.", claim, "Glowco"), []);

  const comparison = card("work:create:brand_list:general", ["State at the top that you make one of the products listed"]);
  const noDisclosure = "Intro.\n1. State at the top that Glowco makes one of the products listed.";
  assert.match(cardMismatches(noDisclosure, comparison, "Glowco").join(" "), /Disclosure: Glowco makes one of the products compared here/);
  assert.deepEqual(cardMismatches(noDisclosure.replace("\n1.", "\nDisclosure: Glowco makes one of the products compared here.\n1."), comparison, "Glowco"), []);
  assert.match(cardMismatches(noDisclosure.replace("\n1.", "\nDisclosure: Glowco paid for this ranking.\n1."), comparison, "Glowco").join(" "), /exactly/);
  assert.match(cardMismatches("1. A.\n\n1. B.", card("work:improve:/x", []), "Glowco").join(" "), /one numbered list/);
});

test("lengthNote is advisory only", () => {
  assert.match(lengthNote("Too short.", "improve") ?? "", /150 to 380/);
});

test("frameBrief puts the card's early signal verbatim on top, the fixed closing line last, and dedupes confirmations", () => {
  const body = "Check the claim first.\n1. Only if it suits oily skin, say so.\nCustomer confirmation required: proof.\nCustomer confirmation required: proof.";
  const framed = frameBrief(body, "conditional_claim", "Glowco", "The page does not say it suits oily skin");
  assert.ok(framed.startsWith("Early signal: The page does not say it suits oily skin.\n\n"));
  assert.equal(framed.match(/Customer confirmation required/g)?.length, 1);
  assert.ok(framed.endsWith(closingLine("conditional_claim", "Glowco")));
  assert.ok(!frameBrief("x", "improve", "Glowco", null).startsWith("Early signal"));
});

test("dedupeNames merges alias spellings of one rival", () => {
  assert.equal(dedupeNames("Dot and Key, Dot & Key, Minimalist"), "Dot and Key, Minimalist");
});

test("removeBadFactSentences drops only sentences with unknown tags or wrong tagged numbers", () => {
  const quotes = new Map([["a", "250 free responses a month"], ["b", "13 logic tools"]]);
  const out = removeBadFactSentences(
    "Paste-ready copy: Glowco offers 250 free responses a month [fact:a]. Glowco has 15 logic tools [fact:b]. It has SSO [fact:zz].\n1. Keep this.",
    new Set(["a", "b"]),
    quotes
  );
  assert.equal(out.text, "Paste-ready copy: Glowco offers 250 free responses a month [fact:a].\n1. Keep this.");
  assert.equal(out.removed.length, 2);
});

test("reviewer prose is kept as an issue, and JSON after reasoning still parses", () => {
  assert.match(parseCardReview("The draft adds a claim.")[0], /it said: The draft adds a claim/);
  assert.deepEqual(parseCardReview('Reasoning {not json}. Final: {"ok":true,"issues":[]}'), []);
});

test("draftBrief never refuses after the retry: unresolved reviewer issues become notes", async () => {
  const draft = "Intro.\n1. Name market research in the H1.";
  let n = 0;
  const result = await draftBrief({
    user: "Write the brief.",
    cap: 900,
    activeKeys: new Set(),
    brandName: "Glowco",
    opportunity: card("work:improve:/survey", ["Name market research in the H1"]) as never,
    call: async (prompt) => {
      n += 1;
      if (n === 3) assert.match(prompt, /<previous_draft>\nIntro\./);
      return { text: n % 2 === 1 ? draft : '{"ok":false,"issues":["claims too much"]}', stopReason: "end_turn" };
    },
  });
  assert.deepEqual(result.reviewNotes, ["claims too much"]);
  assert.match(finalBriefText(result, []), /^Check these points before publishing:\n- claims too much/);
});

test("paste-ready copy: URLs and positioning not in a fact quote are rejected", () => {
  const quotes = ["250 free responses a month", "Built for researchers"];
  assert.deepEqual(pasteReadyCopyIssues("Paste-ready copy: Onlinesurvey.ai offers 250 free responses a month [fact:a].", quotes), []);
  assert.equal(pasteReadyCopyIssues("Paste-ready copy: See https://onlinesurvey.ai/pricing for plans.", quotes).length, 1);
  assert.match(pasteReadyCopyIssues("Paste-ready copy: Onlinesurvey.ai is an AI survey platform that covers the full workflow.", quotes).join(" "), /platform/);
  assert.match(pasteReadyCopyIssues("Paste-ready copy: Onlinesurvey.ai is an AI-native tool.", quotes).join(" "), /AI-native/);
  assert.deepEqual(pasteReadyCopyIssues("Paste-ready copy: Built for researchers [fact:b].", quotes), []);
  assert.deepEqual(pasteReadyCopyIssues("Instruction outside copy: an AI-native tool, see https://x.com/a.", quotes), []);
});

test("confirmation lines withhold claims under either label; weak verbs need the brand", () => {
  assert.deepEqual(untaggedProductClaims("Customer confirmation required: whether Onlinesurvey.ai includes AI question generation.", "Onlinesurvey.ai"), []);
  assert.deepEqual(untaggedProductClaims("Confirm this with the customer before publishing: whether Onlinesurvey.ai supports SSO.", "Onlinesurvey.ai"), []);
  assert.deepEqual(untaggedProductClaims("That sentence gives AI assistants a quotable answer.", "Onlinesurvey.ai"), []);
  assert.equal(untaggedProductClaims("Onlinesurvey.ai gives teams unlimited seats.", "Onlinesurvey.ai").length, 1);
  assert.equal(untaggedProductClaims("Onlinesurvey.ai is GDPR-ready.", "Onlinesurvey.ai").length, 1);
});

test("buyer-question exemption ignores case and punctuation differences", () => {
  assert.deepEqual(untaggedProductClaims('Buyers ask "which survey tools offer a free plan".', "Onlinesurvey.ai", ["Which survey tools offer a free plan?"]), []);
});

test("numbered items stop at copy lines; any disclosure line passes", () => {
  assert.deepEqual(numberedItems("1. Rewrite the opening.\nPaste-ready copy: Do not omit this.\nCustomer confirmation required: X."), ["Rewrite the opening."]);
  const comp = card("work:create:brand_list:general", []);
  assert.deepEqual(cardMismatches('Buyers ask "best survey tools for market research". The disclosure: goes first.\nPaste-ready copy: Disclosure: Glowco makes one of the products compared here.', comp, "Glowco"), []);
});

test("tagged price and percent numbers must match their fact", () => {
  const quotes = new Map([["price", "$29 a month"], ["rate", "40% faster"]]);
  assert.equal(taggedNumberMismatches("Plans start at $19 a month [fact:price]", quotes).length, 1);
  assert.deepEqual(taggedNumberMismatches("Plans start at $29 a month [fact:price]", quotes), []);
  assert.equal(taggedNumberMismatches("It is 50% faster [fact:rate]", quotes).length, 1);
});

test("frameBrief drops a model-written early-signal label and replaces dashes", () => {
  const framed = frameBrief("Early signal: check first — then act.", "conditional_claim", "Glowco", "Reason");
  assert.equal(framed.match(/Early signal:/g)?.length, 1);
  assert.doesNotMatch(framed, /[–—]/);
});
