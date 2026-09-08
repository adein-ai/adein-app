// Collector routing asks whether the serving vendor is credentialed. Without both vendors present
// every collector engine falls back to the API and these tests stop testing the collector.
process.env.BRIGHT_DATA_API_TOKEN = process.env.BRIGHT_DATA_API_TOKEN || "test-bd-token";
process.env.BRIGHT_DATA_SERP_ZONE = process.env.BRIGHT_DATA_SERP_ZONE || "test-zone";
process.env.OXYLABS_USERNAME = process.env.OXYLABS_USERNAME || "test-user";
process.env.OXYLABS_PASSWORD = process.env.OXYLABS_PASSWORD || "test-pass";

import assert from "node:assert/strict";
import test from "node:test";
import { ENGINE_IDS, type EngineId } from "./constants.ts";
import { engineAvailability } from "./kill-switch.ts";

test("engineAvailability: disabled wins, then API engines need a key and collector-only engines need a dataset", () => {
  const availability = engineAvailability({
    disabledEngines: () => ["copilot", "gemini"],
    isApiEngineConfigured: (engine) => engine === "chatgpt" || engine === "gemini",
    isCollectorEngineConfigured: (engine) => engine === "ai_mode" || engine === "copilot",
  });
  assert.deepEqual(availability, {
    chatgpt: "available",
    gemini: "disabled",
    perplexity: "not_configured",
    claude: "not_configured",
    ai_overview: "not_configured",
    ai_mode: "available",
    copilot: "disabled",
  });
  assert.deepEqual(Object.keys(availability), [...ENGINE_IDS]);
});

test("engineAvailability reads the real kill switch from the environment and never throws", () => {
  const previous = process.env.VISIBILITY_ENGINE_DISABLED;
  process.env.VISIBILITY_ENGINE_DISABLED = "ai_mode, Perplexity,bogus";
  try {
    const availability = engineAvailability({
      isApiEngineConfigured: () => true,
      isCollectorEngineConfigured: () => true,
    });
    assert.equal(availability.ai_mode, "disabled");
    assert.equal(availability.perplexity, "disabled");
    assert.equal(availability.chatgpt, "available");
    assert.equal(availability.copilot, "available");
  } finally {
    if (previous === undefined) delete process.env.VISIBILITY_ENGINE_DISABLED;
    else process.env.VISIBILITY_ENGINE_DISABLED = previous;
  }
  // Production wiring (env keys absent in tests): every engine resolves to a valid state.
  const real = engineAvailability();
  for (const engine of ENGINE_IDS as readonly EngineId[]) {
    assert.ok(["available", "disabled", "not_configured"].includes(real[engine]));
  }
});
