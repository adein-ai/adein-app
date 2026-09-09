/** Perplexity: is the 429 a rate limit or an exhausted balance? Also read any quota headers. */
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const r = await fetch("https://api.perplexity.ai/chat/completions", {
  method: "POST",
  headers: { Authorization: `Bearer ${env.PERPLEXITY_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: "hi" }], max_tokens: 16 }),
});
console.log("HTTP", r.status);
const hdrs = {};
for (const [k, v] of r.headers.entries()) {
  if (/ratelimit|credit|balance|quota|retry|x-/i.test(k)) hdrs[k] = v;
}
console.log("headers:", JSON.stringify(hdrs, null, 1).slice(0, 900));
const body = await r.json().catch(() => ({}));
if (r.ok) console.log("OK — account is live. usage:", JSON.stringify(body.usage ?? {}));
else console.log("body:", JSON.stringify(body).slice(0, 400));

// A burst of 8 to see where the wall actually is.
console.log("\n--- burst of 8 concurrent ---");
const results = await Promise.all(Array.from({ length: 8 }, async (_, i) => {
  const res = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PERPLEXITY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: `say ${i}` }], max_tokens: 16 }),
  });
  return res.status;
}));
console.log("statuses:", results.join(","), "| 429s:", results.filter((s) => s === 429).length, "of 8");
