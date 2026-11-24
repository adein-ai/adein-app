import assert from "node:assert/strict";
import { test } from "node:test";
import { siteAccessFromRobots } from "./site-access";

test("legacy bot allow does not override a wildcard block for AdeinBot", () => {
  const access = siteAccessFromRobots("User-agent: ClerAEOBot\nAllow: /\nUser-agent: *\nDisallow: /");
  assert.equal(access.allowed, false);
  assert.equal(access.allowsPath("https://example.com/page"), false);
});

test("an explicit AdeinBot group controls the actual crawler", () => {
  const access = siteAccessFromRobots("User-agent: AdeinBot\nAllow: /\nDisallow: /private\nUser-agent: *\nDisallow: /");
  assert.equal(access.allowed, true);
  assert.equal(access.allowsPath("https://example.com/public"), true);
  assert.equal(access.allowsPath("https://example.com/private"), false);
});
