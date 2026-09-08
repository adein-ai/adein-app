import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const auth = "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64");
const H = { Authorization: auth, "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const t = Date.now();
const sub = await fetch("https://data.oxylabs.io/v1/queries", {
  method: "POST", headers: H,
  body: JSON.stringify({ source: "chatgpt", prompt: "Which brands offer a good niacinamide serum in India?", geo_location: "India", search: true, parse: true }),
});
const job = await sub.json().catch(() => ({}));
console.log(`submit: HTTP ${sub.status} in ${((Date.now() - t) / 1000).toFixed(1)}s  id=${job.id ?? "-"}`);
if (!sub.ok) { console.log("ERROR:", JSON.stringify(job).slice(0, 400)); process.exit(0); }

for (let i = 0; i < 60; i += 1) {
  await sleep(5000);
  const st = await fetch(`https://data.oxylabs.io/v1/queries/${job.id}`, { headers: H });
  const s = await st.json().catch(() => ({}));
  if (s.status === "done" || s.status === "faulted") {
    console.log(`status=${s.status} after ${((Date.now() - t) / 1000).toFixed(1)}s`);
    const r = await fetch(`https://data.oxylabs.io/v1/queries/${job.id}/results`, { headers: H });
    const body = await r.json().catch(() => ({}));
    const c = body?.results?.[0]?.content ?? {};
    console.log("parse_status:", c.parse_status_code, "| model:", c.llm_model);
    console.log("fields:", Object.keys(c).join(", ").slice(0, 220));
    console.log("citations:", (c.citations ?? []).length, "| shopping:", (c.shopping_products ?? []).length);
    console.log("TEXT:", String(c.response_text ?? "").slice(0, 400));
    process.exit(0);
  }
}
console.log("timed out waiting");
