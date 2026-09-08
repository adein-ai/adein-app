import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const key = String(parseEnv(readFileSync(".env.local","utf8")).CHATGPT_COLLECTOR_ALT_KEY ?? "").trim();
const t = Date.now();
const res = await fetch("https://api.cloro.dev/v1/monitor/chatgpt", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ prompt: "Which brands offer a good niacinamide serum in India?", country: "IN", include: { markdown: true } }),
  signal: AbortSignal.timeout(180000),
});
const body = await res.json().catch(() => ({}));
console.log("status:", res.status, "seconds:", ((Date.now()-t)/1000).toFixed(1));
console.log("body:", JSON.stringify(body).slice(0, 600));
