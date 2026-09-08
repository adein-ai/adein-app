import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const key = String(parseEnv(readFileSync(".env.local","utf8")).CHATGPT_COLLECTOR_ALT_KEY ?? "").trim();
const H = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const t0 = Date.now();
const res = await fetch("https://api.cloro.dev/v1/async/task/batch", {
  method: "POST", headers: H,
  body: JSON.stringify([
    { taskType: "CHATGPT", payload: { prompt: "Which brands offer a good niacinamide serum in India?", country: "IN" } },
    { taskType: "CHATGPT", payload: { prompt: "Which brands sell an affordable vitamin C serum in India?", country: "IN" } },
    { taskType: "CHATGPT", payload: { prompt: "Which brands offer a gentle daily facial cleanser in India?", country: "IN" } },
  ]),
});
const body = await res.json().catch(() => ({}));
console.log("BATCH SUBMIT status:", res.status, "in", ((Date.now()-t0)/1000).toFixed(1), "s");
console.log("BATCH BODY:", JSON.stringify(body).slice(0, 700));

// Pull any task ids out of the response, whatever shape it uses.
const ids = JSON.stringify(body).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
console.log("task ids found:", ids.length);
if (!ids.length) process.exit(0);

// Is there an undocumented way to read results back?
for (const path of [`/v1/async/task/${ids[0]}`, `/v1/async/task/${ids[0]}/result`, `/v1/task/${ids[0]}`]) {
  try {
    const r = await fetch(`https://api.cloro.dev${path}`, { headers: H });
    console.log(`GET ${path} -> ${r.status} ${JSON.stringify(await r.json().catch(()=>({}))).slice(0,200)}`);
  } catch (e) { console.log(`GET ${path} -> ${String(e).slice(0,80)}`); }
}
console.log("waiting 90s then re-polling the first task...");
await sleep(90000);
const r2 = await fetch(`https://api.cloro.dev/v1/async/task/${ids[0]}`, { headers: H });
const b2 = await r2.json().catch(()=>({}));
console.log("AFTER WAIT:", r2.status, JSON.stringify(b2).slice(0, 500));
