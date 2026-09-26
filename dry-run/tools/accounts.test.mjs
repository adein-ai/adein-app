// Dry-run capture account checks: the list must be exactly seven complete, distinct accounts.
import assert from "node:assert/strict";
import test from "node:test";
import { folderFor, parseAccountsJson, validateAccounts } from "./accounts.mjs";

const seven = () => Array.from({ length: 7 }, (_, i) => ({ brand: `Brand ${i + 1}`, email: `shuklatejanshu+dryrun0${i + 1}@gmail.com`, password: `pw-${i + 1}-secret` }));

test("seven complete, distinct accounts pass", () => {
  assert.deepEqual(validateAccounts(seven()), []);
});

test("wrong count, empty list and non-array are rejected", () => {
  assert.match(validateAccounts(seven().slice(0, 6)).join(), /expected 7 accounts, got 6/);
  assert.match(validateAccounts([]).join(), /got 0/);
  assert.deepEqual(validateAccounts({}), ["account list is not a JSON array"]);
});

test("missing fields, duplicate emails (any case) and duplicate brand folders are rejected", () => {
  const list = seven();
  list[1].password = "";
  list[2].email = list[0].email.toUpperCase();
  list[3].brand = "brand-1"; // same folder as "Brand 1"
  list[4].brand = "!!!";
  list[5].email = "not-an-email";
  const errors = validateAccounts(list).join("\n");
  assert.match(errors, /account 2: password missing/);
  assert.match(errors, /account 3: duplicate email/);
  assert.match(errors, /account 4: duplicate brand folder brand-1/);
  assert.match(errors, /account 5: brand name has no letters or digits/);
  assert.match(errors, /account 6: email is not an address/);
});

test("no message ever contains a password", () => {
  const list = seven();
  list[0].email = list[1].email;
  const out = validateAccounts(list).join("\n");
  for (const a of seven()) assert.ok(!out.includes(a.password));
  assert.throws(() => parseAccountsJson('[{"password":"pw-leak'), (err) => !String(err.message).includes("pw-leak"));
});

test("brand folder names are stable slugs", () => {
  assert.equal(folderFor("Dot & Key"), "dot-key");
  assert.equal(folderFor("  Mamaearth "), "mamaearth");
});
