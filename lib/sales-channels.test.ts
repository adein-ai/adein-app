import assert from "node:assert/strict";
import test from "node:test";
import { MAX_SALES_CHANNELS, validateSalesChannels } from "./sales-channels";

test("sales channels normalize URLs and dedupe by retailer", () => {
  const result = validateSalesChannels([
    { retailer: " Nykaa.com ", url: "https://www.nykaa.com/brand/example" },
    { retailer: "nykaa.com", url: "https://nykaa.com/a-different-page" },
    { retailer: "own_site", url: null },
    { retailer: "other", url: "https://retailer.example/store" },
  ]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value, [
    { retailer: "nykaa.com", url: "https://www.nykaa.com/brand/example" },
    { retailer: "own_site", url: null },
    { retailer: "other", url: "https://retailer.example/store" },
  ]);
});

test("sales channel URLs must be https and match a registry retailer", () => {
  for (const [input, message] of [
    [[{ retailer: "nykaa.com", url: "http://nykaa.com/brand" }], "must use https"],
    [[{ retailer: "nykaa.com", url: "https://notnykaa.com/brand" }], "must match nykaa.com"],
    [[{ retailer: "nykaa.com", url: "https://nykaa.com.evil.example/brand" }], "must match nykaa.com"],
    [[{ retailer: "unknown.example", url: null }], "Unknown retailer"],
    [[{ retailer: "other", url: null }], "needs a store URL"],
    [[{ retailer: "other", url: "justaword" }], "Invalid URL for other"],
  ] as const) {
    const result = validateSalesChannels(input);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, new RegExp(message));
  }
});

test("bare domains without scheme default to https", () => {
  const result = validateSalesChannels([
    { retailer: "other", url: "retailer.example/store" },
    { retailer: "nykaa.com", url: "www.nykaa.com/brand/example" },
  ]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value, [
    { retailer: "other", url: "https://retailer.example/store" },
    { retailer: "nykaa.com", url: "https://www.nykaa.com/brand/example" },
  ]);
});

test("retailer URLs may use www or a real subdomain", () => {
  const result = validateSalesChannels([
    { retailer: "nykaa.com", url: "https://beauty.nykaa.com/brand" },
    { retailer: "amazon.in", url: "https://www.amazon.in/stores/example" },
  ]);
  assert.equal(result.ok, true);
});

test("an own-site URL must match the saved brand website", () => {
  assert.equal(
    validateSalesChannels(
      [{ retailer: "own_site", url: "https://shop.brand.example/products" }],
      { ownSiteUrl: "https://brand.example" }
    ).ok,
    true
  );
  const wrong = validateSalesChannels(
    [{ retailer: "own_site", url: "https://lookalike.example/products" }],
    { ownSiteUrl: "https://brand.example" }
  );
  assert.equal(wrong.ok, false);
  if (!wrong.ok) assert.match(wrong.error, /must match the brand website/);
});

test("sales channels reject malformed entries and more than the cap", () => {
  assert.equal(validateSalesChannels(null).ok, false);
  assert.equal(validateSalesChannels(["nykaa.com"]).ok, false);
  assert.equal(
    validateSalesChannels(Array.from({ length: MAX_SALES_CHANNELS + 1 }, () => ({ retailer: "own_site" }))).ok,
    false
  );
});
