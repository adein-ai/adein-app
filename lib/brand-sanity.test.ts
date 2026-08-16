import assert from "node:assert/strict";
import test from "node:test";
import { isLikelyGenericTerm, nameDomainCoherent } from "./brand-sanity.ts";

test("flags ingredients and categories as generic", () => {
  // The exact failures observed in ClayHog's Pilgrim demo (teardown 2026-08-09)
  for (const term of [
    "Niacinamide",
    "Vitamin C",
    "Redensyl",
    "AnaGain",
    "Sunscreen",
    "Hyaluronic Acid",
    "SPF 50",
    "Omega 3",
    "Green Tea Extract",
    "vitamin b12",
    "  Shampoo  ",
    "",
  ]) {
    assert.equal(isLikelyGenericTerm(term), true, `${term} should be generic`);
  }
});

test("passes real brands, including tricky ones", () => {
  for (const term of [
    "Mamaearth",
    "Minimalist",
    "The Derma Co",
    "Dot & Key",
    "WOW Skin Science",
    "The Ordinary", // sells niacinamide, is not niacinamide
    "Plum",
    "mCaffeine", // contains 'caffeine' but is not the bare word
    "Foxtale",
    "CeraVe", // contains 'cera' but not bare 'ceramide'
    "Honest Company",
  ]) {
    assert.equal(isLikelyGenericTerm(term), false, `${term} should pass`);
  }
});

test("name-domain coherence catches ingredient→brand mismatches", () => {
  // ClayHog's actual bad rows:
  assert.equal(nameDomainCoherent("Niacinamide", "theordinary.com"), false);
  assert.equal(nameDomainCoherent("Vitamin C", "cerave.com"), false);
  // Legitimate pairs:
  assert.equal(nameDomainCoherent("The Derma Co", "thedermaco.com"), true);
  assert.equal(nameDomainCoherent("Minimalist", "beminimalist.co"), true);
  assert.equal(nameDomainCoherent("Mamaearth", "mamaearth.in"), true);
  assert.equal(nameDomainCoherent("Dot & Key", "dotandkey.com"), true);
  // URL forms and subpaths normalize:
  assert.equal(
    nameDomainCoherent("Mamaearth", "https://www.mamaearth.in/collections"),
    true
  );
  // Too-short names can't be judged, pass rather than block:
  assert.equal(nameDomainCoherent("3M", "3m.com"), true);
  // Empty domain never passes:
  assert.equal(nameDomainCoherent("Anything", ""), false);
});
