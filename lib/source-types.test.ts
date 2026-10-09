import assert from "node:assert/strict";
import test from "node:test";
import {
  classifySourceType,
  isRetailerDomain,
  isRetailerName,
  retailerForDomain,
  RETAILERS,
} from "./source-types";

test("retailer registry contains the required India and global domains", () => {
  const domains = new Set(RETAILERS.map((retailer) => retailer.domain));
  for (const domain of [
    "amazon.in", "amazon.com", "apollopharmacy.in", "netmeds.com", "pharmeasy.in",
    "smytten.com", "healthkart.com", "firstcry.com", "jiomart.com", "swiggy.com",
    "dmart.in", "boots.com", "superdrug.com", "lookfantastic.com", "cultbeauty.co.uk",
    "feelunique.com", "yesstyle.com", "stylevana.com", "oliveyoung.com", "beautybay.com",
    "nykaaman.com", "nykaafashion.com",
  ]) {
    assert.ok(domains.has(domain), `${domain} is missing`);
  }
});

test("retailer domains accept URLs, www and real subdomains", () => {
  assert.equal(isRetailerDomain("https://www.nykaa.com/skin-care"), true);
  assert.equal(isRetailerDomain("beauty.nykaa.com"), true);
  assert.equal(isRetailerDomain("https://smile.amazon.co.uk/item"), true);
  assert.equal(retailerForDomain("https://www.tirabeauty.com/brands")?.domain, "tirabeauty.com");
});

test("retailer domains reject lookalikes and malformed values", () => {
  for (const value of [
    "notnykaa.com",
    "nykaa.com.evil.example",
    "amazonian.com",
    "amazon.com.evil.example",
    "",
    "not a host",
  ]) {
    assert.equal(isRetailerDomain(value), false, value);
    assert.equal(retailerForDomain(value), null, value);
  }
});

test("retailer names match display names and aliases case-insensitively", () => {
  for (const name of ["Tira", "tira beauty", "NYKAA", "1mg", "Apollo", "apollo pharmacy", "Instamart"]) {
    assert.equal(isRetailerName(name), true, name);
  }
  assert.equal(isRetailerName("Not Nykaa"), false);
  assert.equal(isRetailerName("Targeted Skincare"), false);
});

test("source classification keeps retailer and Amazon marketplace behavior", () => {
  assert.equal(classifySourceType("blog.smytten.com", false).type, "marketplace");
  assert.equal(classifySourceType("amazon.co.uk", false).type, "marketplace");
  assert.equal(classifySourceType("notamazon.com", false).type, "other");
  assert.equal(classifySourceType("amazon.com.evil.example", false).type, "other");
});
