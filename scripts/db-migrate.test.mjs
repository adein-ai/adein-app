import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractProjectRef,
  parseMigrationFilename,
  findPendingMigrations,
} from "./db-migrate.mjs";

describe("extractProjectRef", () => {
  it("extracts Supabase project ref from valid URLs", () => {
    assert.equal(
      extractProjectRef("https://abcdefghijklmnopqrst.supabase.co"),
      "abcdefghijklmnopqrst"
    );
    assert.equal(extractProjectRef("http://localhost:3000"), null);
    assert.equal(extractProjectRef(""), null);
  });
});

describe("parseMigrationFilename", () => {
  it("parses timestamped SQL migration filenames", () => {
    assert.deepEqual(
      parseMigrationFilename("20261203120000_persist_onboarding_tx.sql"),
      {
        filename: "20261203120000_persist_onboarding_tx.sql",
        version: "20261203120000",
        name: "persist_onboarding_tx",
      }
    );
    assert.equal(parseMigrationFilename("README.md"), null);
  });
});

describe("findPendingMigrations", () => {
  it("matches applied migrations by either version or name", () => {
    const files = [
      { filename: "20260615151500_workspaces_onboarding.sql", version: "20260615151500", name: "workspaces_onboarding" },
      { filename: "20260809120000_shared_rate_limits.sql", version: "20260809120000", name: "shared_rate_limits" },
      { filename: "20261203120000_persist_onboarding_tx.sql", version: "20261203120000", name: "persist_onboarding_tx" },
    ];
    const applied = [
      { version: "20260615151500", name: "workspaces_onboarding" },
      { version: "different_ts", name: "shared_rate_limits" },
    ];

    const pending = findPendingMigrations(files, applied);
    assert.deepEqual(
      pending.map((p) => p.filename),
      ["20261203120000_persist_onboarding_tx.sql"]
    );
  });
});
