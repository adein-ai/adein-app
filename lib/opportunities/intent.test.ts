import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyArea, ownPageRole, promptIntent, specificTerms, topicKey } from "./intent";

const terms = (text: string) => specificTerms(text).map((t) => t.term).sort();

test("specificTerms: an eye serum is eye care, not a serum", () => {
  assert.deepEqual(terms("best eye serum for dark circles"), ["dark circles", "eye care"]);
  assert.deepEqual(terms("best eye cream for dark circles"), ["dark circles", "eye care"]);
  assert.deepEqual(terms("vitamin c serum for pigmentation"), ["pigmentation", "serum", "vitamin c"]);
});

test("bodyArea: hair and face are different areas; neutral terms decide nothing", () => {
  assert.equal(bodyArea(["shampoo", "hair fall"]), "hair");
  assert.equal(bodyArea(["serum", "grey hair"]), "hair");
  assert.equal(bodyArea(["serum", "acne"]), "skin");
  assert.equal(bodyArea(["body lotion", "dry"]), "body");
  assert.equal(bodyArea(["serum", "niacinamide"]), null);
});

test("promptIntent: brand lists, products, categories, comparisons, education", () => {
  assert.equal(promptIntent("Which Indian skincare brands are good for science-led skincare?"), "brand_list");
  assert.equal(promptIntent("what are the best alternatives to Minimalist skincare in India"), "brand_list");
  assert.equal(promptIntent("best AI survey platforms for research teams"), "brand_list");
  // A format makes it a product question, even when it asks "which brands".
  assert.equal(promptIntent("Which brands make a moisturiser for sensitive skin?"), "product");
  assert.equal(promptIntent("best niacinamide serum for oily skin"), "product");
  // A kit is something you buy.
  assert.equal(promptIntent("I want to buy a complete skincare routine kit for pigmentation and dark spots in India"), "product");
  assert.equal(promptIntent("best sunscreens in India"), "category");
  assert.equal(promptIntent("what are good products for oily skin"), "category");
  assert.equal(promptIntent("recommend products for dry skin"), "category");
  assert.equal(promptIntent("products for sensitive skin"), "category");
  assert.equal(promptIntent("Minimalist vs The Derma Co niacinamide", ["Minimalist", "The Derma Co"]), "comparison");
  // One known name is not a comparison.
  assert.equal(promptIntent("Is Minimalist better than others?", ["Minimalist"]), "educational");
  assert.equal(promptIntent("how to layer niacinamide and vitamin c"), "educational");
});

test("topicKey: the same specific terms group together, routine ignored", () => {
  assert.equal(topicKey("best niacinamide serum for oily skin", "product"), topicKey("niacinamide serum oily skin under 500", "product"));
  assert.equal(topicKey("a simple routine for barrier repair", "educational"), "educational:barrier");
});

test("ownPageRole: URL decides first; a blog post with add to cart is an article", () => {
  assert.equal(ownPageRole("https://x.com/blogs/news/niacinamide-guide", { hasAddToCart: true, jsonLdTypes: ["Product"] }), "article");
  assert.equal(ownPageRole("https://x.com/products/eye-serum"), "product");
  assert.equal(ownPageRole("https://x.com/collections/serum"), "collection");
  assert.equal(ownPageRole("https://x.com/collections/all"), "index");
  assert.equal(ownPageRole("https://x.com/blogs/news"), "index");
  assert.equal(ownPageRole("https://x.com/pages/contact"), "utility");
  assert.equal(ownPageRole("https://x.com/"), "home");
  assert.equal(ownPageRole("https://x.com/our-story", { jsonLdTypes: ["BlogPosting"] }), "article");
  assert.equal(ownPageRole("https://x.com/our-story"), "other");
});
