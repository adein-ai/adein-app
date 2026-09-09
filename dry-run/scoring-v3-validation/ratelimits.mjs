/** One minimal request per vendor, to read real rate-limit headers instead of guessing. */
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const show = (name, res, keys) => {
  const h = {};
  for (const [k, v] of res.headers.entries()) if (keys.some((p) => k.toLowerCase().includes(p))) h[k] = v;
  console.log(`\n=== ${name} === HTTP ${res.status}`);
  console.log(Object.keys(h).length ? JSON.stringify(h, null, 1) : "(no rate-limit headers exposed)");
};

// OpenAI
try {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-5.4-mini", messages: [{ role: "user", content: "hi" }], max_completion_tokens: 5 }),
  });
  show("OpenAI", r, ["ratelimit"]);
  if (!r.ok) console.log("body:", JSON.stringify(await r.json()).slice(0, 300));
} catch (e) { console.log("OpenAI probe failed:", String(e).slice(0, 150)); }

// Perplexity
try {
  const r = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PERPLEXITY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: "hi" }], max_tokens: 5 }),
  });
  show("Perplexity", r, ["ratelimit", "credit", "balance", "quota", "retry"]);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) console.log("body:", JSON.stringify(body).slice(0, 400));
  else console.log("ok, usage:", JSON.stringify(body.usage ?? {}).slice(0, 200));
} catch (e) { console.log("Perplexity probe failed:", String(e).slice(0, 150)); }

// Anthropic
try {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-4-5", max_tokens: 5, messages: [{ role: "user", content: "hi" }] }),
  });
  show("Anthropic", r, ["ratelimit", "retry"]);
} catch (e) { console.log("Anthropic probe failed:", String(e).slice(0, 150)); }

// Gemini
try {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: "hi" }] }] }),
  });
  show("Gemini", r, ["ratelimit", "quota", "retry"]);
  if (!r.ok) console.log("body:", JSON.stringify(await r.json()).slice(0, 300));
} catch (e) { console.log("Gemini probe failed:", String(e).slice(0, 150)); }
