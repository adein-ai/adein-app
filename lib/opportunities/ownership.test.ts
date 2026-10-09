import assert from "node:assert/strict";
import { test } from "node:test";
import { competingNames, domainLabel, provenVendorOwner, publisherOf, savedSiteOwner, sellerPublisher } from "./ownership";

test("savedSiteOwner: only the saved website (and its subdomains) proves ownership", () => {
  const sites = [{ name: "Qualtrics", url: "https://www.qualtrics.com" }, { name: "Rival", url: "https://medium.com/@rival" }];
  assert.equal(savedSiteOwner("https://blog.qualtrics.com/survey-tools", sites), "Qualtrics");
  assert.equal(savedSiteOwner("https://qualtrics.example.com/x", sites), null);
  // A profile on a shared platform never makes the platform a competitor's site.
  assert.equal(savedSiteOwner("https://medium.com/@someone-else/post", sites), null);
});

test("provenVendorOwner: needs the domain AND the page's own name (Dot & Key)", () => {
  assert.equal(domainLabel("https://www.dotandkey.com/products/x"), "dotandkey");
  assert.equal(provenVendorOwner("https://www.dotandkey.com/products/x", ["Dot & Key"], "Dot & Key Skincare"), "Dot & Key");
  // Domain alone is not proof.
  assert.equal(provenVendorOwner("https://sprig.com/guides/x", ["Sprig"], "Some Review Site"), null);
  // The logo-derived site name is.
  assert.equal(provenVendorOwner("https://sprig.com/guides/x", ["Sprig"], "Best AI survey platforms Sprig"), "Sprig");
});

test("publisherOf: a retailer is never a competitor, even when an answer names it", () => {
  assert.deepEqual(publisherOf("https://www.nykaa.com/beauty-blog/best-serums", [], ["Nykaa"], "Nykaa"), { kind: "retailer", domain: "nykaa.com" });
  assert.deepEqual(publisherOf("https://www.amazon.in/dp/B0", [], ["Amazon"], "Amazon.in"), { kind: "retailer", domain: "amazon.in" });
  assert.deepEqual(competingNames(["Nykaa", "Minimalist", "Amazon", "Minimalist", " "]), ["Minimalist"]);
});

test("sellerPublisher: a store selling on the page is a seller, an affiliate review site is not", () => {
  const independent = { kind: "independent" } as const;
  const store = sellerPublisher("https://shop.example.com/blog/top-serums", independent, {
    hasAddToCart: true,
    jsonLdTypes: ["Product"],
    priceCount: 4,
    siteName: "Example Shop",
  });
  assert.deepEqual(store, { kind: "competitor", name: "Example Shop", proof: "sells_products" });
  const review = sellerPublisher("https://reviews.example.com/top-serums", independent, { hasAddToCart: false, jsonLdTypes: ["Article"], priceCount: 6, siteName: "Reviews" });
  assert.deepEqual(review, independent);
});
