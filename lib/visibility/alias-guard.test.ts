// Generic-alias guard: category phrases are not brand names; spellings of the brand are.
import assert from "node:assert/strict";
import test from "node:test";
import { filterGenericAliases, isGenericAlias } from "./alias-guard.ts";

test("category phrases are rejected (Day 0: 'market research' for Onlinesurvey.ai)", () => {
  for (const alias of ["market research", "online survey", "survey ai", "survey tool", "skincare", "Sunscreen", "AI platform", "best skincare brand"]) {
    assert.equal(isGenericAlias(alias, "Onlinesurvey.ai"), true, alias);
  }
});

test("spellings of the brand survive even when made of common words", () => {
  assert.equal(isGenericAlias("Online Survey AI", "Onlinesurvey.ai"), false);
  assert.equal(isGenericAlias("onlinesurvey", "Onlinesurvey.ai"), false);
  assert.equal(isGenericAlias("The Face Shop", "TheFaceShop"), false);
});

test("distinctive names are never touched", () => {
  for (const [alias, brand] of [["Dot and Key", "Dot & Key"], ["DnK", "Dot & Key"], ["Minimalist", "Minimalist"], ["Re'equil", "Re'equil"], ["Mamaearth", "Honasa"]]) {
    assert.equal(isGenericAlias(alias, brand), false, alias);
  }
});

test("filter keeps order and drops only generic ones", () => {
  assert.deepEqual(
    filterGenericAliases(["Online Survey AI", "onlinesurvey", "market research"], "Onlinesurvey.ai"),
    ["Online Survey AI", "onlinesurvey"]
  );
});
