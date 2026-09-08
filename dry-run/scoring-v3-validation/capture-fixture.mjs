import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const H = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sub = await fetch("https://data.oxylabs.io/v1/queries", {
  method: "POST", headers: H,
  body: JSON.stringify({ source: "chatgpt", prompt: "Which brands offer a good niacinamide serum in India?", geo_location: "India", search: true, parse: true }),
});
const job = await sub.json();
console.log("submitted", job.id, "keys:", Object.keys(job).join(","));
for (let i = 0; i < 60; i += 1) {
  await sleep(5000);
  const st = await fetch(`https://data.oxylabs.io/v1/queries/${job.id}`, { headers: H });
  const s = await st.json();
  if (s.status !== "done" && s.status !== "faulted") continue;
  const r = await fetch(`https://data.oxylabs.io/v1/queries/${job.id}/results`, { headers: H });
  const results = await r.json();
  mkdirSync("lib/visibility/v3/__fixtures__/collector", { recursive: true });
  writeFileSync("lib/visibility/v3/__fixtures__/collector/oxylabs-chatgpt.json",
    JSON.stringify({ submitResponse: job, statusResponse: s, resultsResponse: results }, null, 2));
  const c = results?.results?.[0]?.content ?? {};
  console.log("captured. content keys:", Object.keys(c).join(", "));
  console.log("citations[0]:", JSON.stringify((c.citations ?? [])[0] ?? null).slice(0, 260));
  console.log("shopping_products[0]:", JSON.stringify((c.shopping_products ?? [])[0] ?? null).slice(0, 300));
  console.log("search_queries[0]:", JSON.stringify((c.search_queries ?? [])[0] ?? null).slice(0, 160));
  break;
}
