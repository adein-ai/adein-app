import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyContent, extractContentFacts, namesIn, type ContentFacts } from "./page-content";

function facts(over: Partial<ContentFacts>): ContentFacts {
  return {
    title: "",
    h1: "",
    headings: [],
    jsonLdTypes: [],
    listItems: 0,
    priceCount: 0,
    hasAddToCart: false,
    siteName: "",
    wordCount: 800,
    namesInHeadings: [],
    namesInText: [],
    inclusionRoute: false,
    hasAuthor: false,
    tables: 0,
    hasFaq: false,
    selfNames: [],
    ...over,
  };
}

test("classifyContent: a number in the URL or title is not a list", () => {
  const c = classifyContent(
    "https://www.imarcgroup.com/india-skincare-market-2034",
    facts({ title: "India Skincare Market Size, Share 2034", h1: "India Skincare Market Report 2034", headings: ["Market overview", "Key players"], jsonLdTypes: ["Article"], wordCount: 1500 }),
    "editorial"
  );
  assert.notEqual(c.type, "listicle");
  assert.equal(c.type, "article");
});

test("classifyContent: a roundup needs a list title and a list-shaped body", () => {
  const list = classifyContent(
    "https://blog.example.com/top-10-serums-for-pigmentation",
    facts({ title: "10 Best Serums for Pigmentation", headings: ["1. Minimalist Alpha Arbutin", "2. The Derma Co Kojic", "3. Dot & Key Vitamin C", "4. Foxtale Niacinamide"] }),
    "editorial"
  );
  assert.equal(list.type, "listicle");
  assert.equal(list.confidence, "high");
  // The same title over an ordinary article body is not decided by rules.
  const plain = classifyContent("https://blog.example.com/best-serums", facts({ title: "Best serums", headings: ["Why serums work"] }), "editorial");
  assert.notEqual(plain.type, "listicle");
});

test("classifyContent: marketplace product, category grid and search pages", () => {
  const product = classifyContent(
    "https://www.amazon.in/Minimalist-Niacinamide-Serum/dp/B08",
    facts({ title: "Minimalist 10% Niacinamide Serum", jsonLdTypes: ["Product"], hasAddToCart: true, priceCount: 2 }),
    "marketplace"
  );
  assert.equal(product.type, "product_page");
  const grid = classifyContent(
    "https://www.purplle.com/collections/face-serums",
    facts({ title: "Face Serums", priceCount: 40, jsonLdTypes: ["ItemList"], headings: ["Filters"] }),
    "marketplace"
  );
  assert.equal(grid.type, "category_page");
  const search = classifyContent("https://www.nykaa.com/search/result?q=niacinamide", facts({ priceCount: 30 }), "marketplace");
  assert.equal(search.type, "search");
});

test("classifyContent: comparison needs the title and two named options", () => {
  const c = classifyContent(
    "https://example.com/minimalist-vs-derma-co",
    facts({ title: "Minimalist vs The Derma Co", namesInText: ["Minimalist", "The Derma Co"] }),
    "editorial"
  );
  assert.equal(c.type, "comparison");
});

test("extractContentFacts: the home-link logo names the site (Sprig)", () => {
  const html = `<html><head><title>Best AI survey platforms 2026 buyers guide</title></head><body>
    <header><a href="/"><img src="https://cdn.example.com/assets/3f9a2b1c4d5e6f70_sprig-logo.svg" alt="Sprig"></a></header>
    <article><h1>Best AI survey platforms</h1><h2>1. Sprig</h2><p>text</p></article></body></html>`;
  const f = extractContentFacts(html, ["Sprig"]);
  assert.ok(f.selfNames.includes("Sprig"));
  assert.ok(f.selfNames.some((n) => /sprig logo/i.test(n)));
});

test("extractContentFacts: JSON-LD publisher, add to cart and FAQ", () => {
  const html = `<html><head><title>Ceramide moisturizer</title>
    <script type="application/ld+json">{"@type":"Product","brand":{"@type":"Brand","name":"Oleum Cottage"}}</script>
    <script type="application/ld+json">{"@type":"FAQPage"}</script></head>
    <body><main><h1>Ceramide Barrier Repair</h1><form action="/cart/add"><button>Add to cart</button></form><p>₹599</p></main></body></html>`;
  const f = extractContentFacts(html);
  assert.equal(f.hasAddToCart, true);
  assert.equal(f.hasFaq, true);
  assert.ok(f.jsonLdTypes.includes("Product"));
  assert.ok(f.selfNames.includes("Oleum Cottage"));
});

test("extractContentFacts: JSON-LD traversal has a node budget", () => {
  const graph = Array.from({ length: 2_100 }, (_, i) => ({ "@type": "Thing", name: `Node ${i}` }));
  graph.push({ "@type": "Organization", name: "Late Publisher" });
  const html = `<script type="application/ld+json">${JSON.stringify({ "@graph": graph })}</script>`;
  const f = extractContentFacts(html);
  assert.ok(!f.selfNames.includes("Late Publisher"));
});

test("namesIn: Dot & Key matches dot and key", () => {
  assert.deepEqual(namesIn("We tried Dot and Key and Minimalist", ["Dot & Key", "Minimalist", "Ab"]), ["Dot & Key", "Minimalist"]);
});
