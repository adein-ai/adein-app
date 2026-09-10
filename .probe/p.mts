process.env.OXYLABS_USERNAME = "u";
process.env.OXYLABS_PASSWORD = "p";
process.env.OPENAI_API_KEY = "k"; process.env.ANTHROPIC_API_KEY = "k";
process.env.GEMINI_API_KEY = "k"; process.env.PERPLEXITY_API_KEY = "k";
process.env.VISIBILITY_ENGINE_DISABLED = "ai_overview,ai_mode,copilot";
process.env.VISIBILITY_V3_ENABLED = "false";
process.env.VISIBILITY_V3_WORKSPACES = "ws-1";
delete process.env.BRIGHT_DATA_API_TOKEN;
delete process.env.BRIGHT_DATA_WEBHOOK_SECRET;
delete process.env.BRIGHT_DATA_SERP_ZONE;

import { collectorVendorFor, hasBrightDataWebhookSecret, collectorDatasetId, brightDataSerpZone, isCollectorEnabled } from "../lib/visibility/v3/config.ts";
import { methodFor } from "../lib/visibility/v3/roster.ts";
import { vendorFor } from "../lib/visibility/v3/runs-store.ts";
import { triggerCollectorJob } from "../lib/visibility/v3/collector/client.ts";
import { handleBrightDataWebhook } from "../lib/visibility/v3/collector/webhook-handler.ts";

const roster = { collectorOptOut: false, market: "IN" } as any;
console.log("isCollectorEnabled:", isCollectorEnabled());
console.log("hasBrightDataWebhookSecret:", hasBrightDataWebhookSecret());
console.log("brightDataSerpZone:", brightDataSerpZone());
console.log("collectorDatasetId(chatgpt) [no env]:", collectorDatasetId("chatgpt" as any));
console.log("methodFor(chatgpt, scheduled, IN):", methodFor("chatgpt" as any, "scheduled" as any, roster));
console.log("vendorFor(chatgpt, browser_collector, IN):", vendorFor("chatgpt" as any, "browser_collector" as any, "IN"));
console.log("--- multi-market: run created from primary IN, but run.market = ES ---");
console.log("collectorVendorFor(chatgpt, 'ES'):", collectorVendorFor("chatgpt" as any, "ES"));
console.log("methodFor(gemini, scheduled, IN):", methodFor("gemini" as any, "scheduled" as any, roster));

try {
  await triggerCollectorJob({ engine: "chatgpt" as any, jobs: [{ promptHash: "h", promptText: "t" } as any], market: "ES", language: "en" }, { fetchImpl: (async () => { throw new Error("SHOULD NOT REACH NETWORK"); }) as any });
  console.log("triggerCollectorJob: no throw (unexpected)");
} catch (e: any) {
  console.log("triggerCollectorJob THREW:", e.name, "|", e.message);
}

const res = await handleBrightDataWebhook(new Request("https://a.example.com/api/webhooks/brightdata?snapshot_id=sd_abc123def456", { method: "POST", body: "{}" }), {
  store: { insertEvent: async () => { throw new Error("store touched!"); }, findRunByVendorJob: async () => { throw new Error("store touched!"); }, markEvent: async () => { throw new Error("store touched!"); } },
  loadCompleteRun: async () => { throw new Error("worker touched!"); },
});
console.log("unauth webhook POST ->", res.status, await res.text());
