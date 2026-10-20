import assert from "node:assert/strict";
import test from "node:test";
import { allowlistGrantAllowed, allowlistGrantShape, dryRunGrantReason, entitlementReplaceable } from "./dry-run-allowlist.ts";
import { isDryRunReason, isManualOnlyReason } from "./visibility/v3/dry-run.ts";

test("an allow-listed email grants one workspace only", () => {
  assert.equal(allowlistGrantAllowed({ used_by_workspace_id: null }, "ws-1"), true);
  assert.equal(allowlistGrantAllowed({ used_by_workspace_id: "ws-1" }, "ws-1"), true, "re-running onboarding on the same workspace is fine");
  assert.equal(allowlistGrantAllowed({ used_by_workspace_id: "ws-1" }, "ws-2"), false);
});

test("a paid Stripe subscription is never replaced by the grant", () => {
  assert.equal(entitlementReplaceable(null), true);
  assert.equal(entitlementReplaceable({ source: "manual" }), true);
  assert.equal(entitlementReplaceable({ source: "stripe" }), false);
});

test("the grant reason turns on the dry-run schedule and removes the subscription layer", () => {
  assert.equal(isDryRunReason(dryRunGrantReason("shuklatejanshu+dryrun05@gmail.com")), true);
});

test("the manual-only marker is stripped from addons and switches the grant reason", () => {
  assert.deepEqual(allowlistGrantShape(["claude", "manual-only"]), { addons: ["claude"], manualOnly: true });
  assert.deepEqual(allowlistGrantShape(["claude"]), { addons: ["claude"], manualOnly: false });
  assert.deepEqual(allowlistGrantShape(null), { addons: ["claude"], manualOnly: false });
  assert.equal(dryRunGrantReason("a@b.c", true), "dry-run manual-only allowlist a@b.c");
  assert.equal(isManualOnlyReason(dryRunGrantReason("a@b.c", true)), true);
  assert.equal(isManualOnlyReason(dryRunGrantReason("a@b.c")), false);
});
