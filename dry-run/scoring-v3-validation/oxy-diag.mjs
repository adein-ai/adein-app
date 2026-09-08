import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const u = env.OXYLABS_USERNAME ?? "", p = env.OXYLABS_PASSWORD ?? "";
console.log(`username: ${u.length} chars, charset ${/^[A-Za-z0-9_]+$/.test(u) ? "alnum/underscore" : "has symbols"}`);
console.log(`password: ${p.length} chars, charset ${/^[A-Za-z0-9_]+$/.test(p) ? "alnum/underscore" : "has symbols"}`);
const auth = "Basic " + Buffer.from(`${u}:${p}`).toString("base64");
for (const [label, body] of [
  ["simple universal target", { source: "universal", url: "https://example.com" }],
  ["chatgpt target", { source: "chatgpt", prompt: "test", parse: true }],
]) {
  const res = await fetch("https://realtime.oxylabs.io/v1/queries", {
    method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
  });
  const txt = await res.text().catch(() => "");
  console.log(`${label}: HTTP ${res.status} ${txt.slice(0, 200)}`);
}
