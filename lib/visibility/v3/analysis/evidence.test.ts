import assert from "node:assert/strict";
import test from "node:test";
import { findAliasSpans } from "./deterministic";
import { gateSpans, isAmbiguousAlias, resolvePending } from "./evidence";

const NO_CORROBORATION = { llmNamed: false, domainHit: false, cardHit: false };
const LLM_NAMED = { llmNamed: true, domainHit: false, cardHit: false };

function gate(text: string, alias: string) {
  return gateSpans(text, findAliasSpans(text, [alias]));
}

test("ambiguity: only single-token ordinary words need evidence", () => {
  assert.equal(isAmbiguousAlias("Minimalist"), true);
  assert.equal(isAmbiguousAlias("simple"), true);
  assert.equal(isAmbiguousAlias("Dot & Key"), false);
  assert.equal(isAmbiguousAlias("Plum Goodness"), false);
  // A one-word name that is not an ordinary word never needs corroboration.
  assert.equal(isAmbiguousAlias("Cetaphil"), false);
});

test("the audit case: a descriptive adjective is not a brand mention", () => {
  // Verbatim shape of the three false positives found on 2026-09-08.
  const text = "Look for a minimalist formula with niacinamide and few actives.";
  const result = resolvePending(gate(text, "Minimalist"), NO_CORROBORATION);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].reason, "descriptive_use");
  assert.match(result.rejected[0].snippet, /minimalist formula/);
});

test("descriptive use is still rejected when another brand owns the sentence", () => {
  const text = "Cetaphil offers a very minimalist blend for sensitive skin.";
  const result = resolvePending(gate(text, "Minimalist"), NO_CORROBORATION);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected[0].reason, "descriptive_use");
});

test("genuine brand mentions survive the gate", () => {
  const capitalised = resolvePending(
    gate("For budget picks, Minimalist works well on oily skin.", "Minimalist"),
    NO_CORROBORATION
  );
  assert.equal(capitalised.accepted.length, 1);
  assert.equal(capitalised.accepted[0].evidence, "proper_noun");

  // A marker phrase carries a lowercase mention that capitalisation alone would have missed.
  const marker = resolvePending(gate("Try the serum by minimalist for oily skin.", "Minimalist"), NO_CORROBORATION);
  assert.equal(marker.accepted[0].evidence, "brand_marker");
  const verbMarker = resolvePending(gate("For budget picks, Minimalist has a 10% serum.", "Minimalist"), NO_CORROBORATION);
  assert.equal(verbMarker.accepted[0].evidence, "brand_marker");

  const possessive = resolvePending(gate("Minimalist's serum is well reviewed.", "Minimalist"), NO_CORROBORATION);
  assert.equal(possessive.accepted[0].evidence, "possessive");

  const listed = resolvePending(gate("Options:\n- Minimalist 10% Niacinamide\n- Cetaphil", "Minimalist"), NO_CORROBORATION);
  assert.equal(listed.accepted[0].evidence, "list_item");
});

test("an unambiguous multi-word brand needs no extra evidence", () => {
  const result = resolvePending(gate("dot and key has a vitamin C serum.", "Dot & Key"), NO_CORROBORATION);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.accepted[0].evidence, "unambiguous");
});

test("sentence-initial capitalisation alone is pending, not accepted", () => {
  const text = "Minimalist routines suit beginners best.";
  const raw = gate(text, "Minimalist");
  assert.equal(raw.pending.length, 1);
  assert.equal(raw.accepted.length, 0);
  // With nothing else in the answer confirming the brand, it does not count.
  assert.equal(resolvePending(raw, NO_CORROBORATION).accepted.length, 0);
  assert.equal(resolvePending(raw, NO_CORROBORATION).rejected[0].reason, "uncorroborated");
});

test("corroboration promotes a pending span", () => {
  const raw = gate("Minimalist routines suit beginners best.", "Minimalist");
  const byExtractor = resolvePending(raw, LLM_NAMED);
  assert.equal(byExtractor.accepted.length, 1);
  assert.equal(byExtractor.accepted[0].evidence, "corroborated");

  const byDomain = resolvePending(raw, { llmNamed: false, domainHit: true, cardHit: false });
  assert.equal(byDomain.accepted.length, 1);

  const byCard = resolvePending(raw, { llmNamed: false, domainHit: false, cardHit: true });
  assert.equal(byCard.accepted.length, 1);
});

test("one accepted occurrence corroborates the rest in the same answer", () => {
  const text = "Minimalist routines suit beginners. For that, Minimalist sells a 10% serum.";
  const raw = gate(text, "Minimalist");
  assert.equal(raw.accepted.length, 1);
  assert.equal(raw.pending.length, 1);
  const resolved = resolvePending(raw, NO_CORROBORATION);
  assert.equal(resolved.accepted.length, 2);
  // Accepted spans stay in reading order so the first one can set position.
  assert.ok(resolved.accepted[0].start < resolved.accepted[1].start);
});

test("a rejected descriptive use never contributes a position", () => {
  // The adjective appears first; the real brand appears later. Position must come from the real one.
  const text = "Pick a minimalist formula. Cetaphil and Minimalist both work.";
  const resolved = resolvePending(gate(text, "Minimalist"), NO_CORROBORATION);
  assert.equal(resolved.accepted.length, 1);
  assert.ok(resolved.accepted[0].start > text.indexOf("minimalist formula"));
});

test("every accepted span carries inspectable evidence", () => {
  const resolved = resolvePending(gate("Budget pick: Minimalist 10% Niacinamide.", "Minimalist"), NO_CORROBORATION);
  for (const span of resolved.accepted) {
    assert.ok(span.evidence, "evidence kind is required on an accepted span");
    assert.ok(span.snippet.length > 0, "snippet is required for customer inspection");
  }
});
