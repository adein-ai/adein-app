import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const key = String(parseEnv(readFileSync(".env.local","utf8")).CHATGPT_COLLECTOR_ALT_KEY ?? "").trim();
const call = async (i) => {
  const t = Date.now();
  try {
    const res = await fetch("https://api.cloro.dev/v1/monitor/chatgpt", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: `Which brands sell a face serum option ${i} in India?`, country: "IN" }),
      signal: AbortSignal.timeout(180000),
    });
    const b = await res.json().catch(() => ({}));
    return { i, status: res.status, s: +((Date.now()-t)/1000).toFixed(1), err: b?.error ? JSON.stringify(b.error) : null };
  } catch (e) { return { i, status: 0, s: +((Date.now()-t)/1000).toFixed(1), err: String(e).slice(0,80) }; }
};
console.log("--- 4 concurrent ---");
for (const r of await Promise.all([1,2,3,4].map(call))) console.log(JSON.stringify(r).slice(0,300));
