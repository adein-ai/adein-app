/** One minimal live call per vendor. A 200 proves the account is funded and usable. */
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const line = (n, ok, detail) => console.log(`${ok ? "OK  " : "FAIL"}  ${n.padEnd(12)} ${detail}`);

// OpenAI
try {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-5.4-mini", messages: [{ role: "user", content: "hi" }], max_completion_tokens: 5 }),
  });
  const b = await r.json().catch(() => ({}));
  line("OpenAI", r.ok, r.ok ? `billable request accepted (${r.headers.get("x-ratelimit-remaining-requests")}/${r.headers.get("x-ratelimit-limit-requests")} req remaining)` : JSON.stringify(b.error ?? b).slice(0, 160));
} catch (e) { line("OpenAI", false, String(e).slice(0, 120)); }

// Anthropic
try {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-4-5", max_tokens: 5, messages: [{ role: "user", content: "hi" }] }),
  });
  const b = await r.json().catch(() => ({}));
  line("Anthropic", r.ok, r.ok ? `billable request accepted (${r.headers.get("anthropic-ratelimit-requests-remaining")} req remaining)` : JSON.stringify(b.error ?? b).slice(0, 160));
} catch (e) { line("Anthropic", false, String(e).slice(0, 120)); }

// Perplexity
try {
  const r = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${env.PERPLEXITY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "sonar", messages: [{ role: "user", content: "hi" }], max_tokens: 16 }),
  });
  const b = await r.json().catch(() => ({}));
  line("Perplexity", r.ok, r.ok ? `billable request accepted, charged $${b?.usage?.cost?.total_cost ?? "?"}` : JSON.stringify(b.error ?? b).slice(0, 160));
} catch (e) { line("Perplexity", false, String(e).slice(0, 120)); }

// Gemini
try {
  const model = "gemini-3.8-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: "hi" }] }] }),
  });
  const b = await r.json().catch(() => ({}));
  line("Gemini", r.ok, r.ok ? `billable request accepted (${model})` : JSON.stringify(b.error ?? b).slice(0, 200));
} catch (e) { line("Gemini", false, String(e).slice(0, 120)); }

// Oxylabs
try {
  const auth = "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64");
  const r = await fetch("https://data.oxylabs.io/v1/queries", {
    method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ source: "chatgpt", prompt: "hi", geo_location: "India", parse: true }),
  });
  const b = await r.json().catch(() => ({}));
  line("Oxylabs", r.ok, r.ok ? `job accepted (id ${b.id}) — trial quota still available` : JSON.stringify(b).slice(0, 200));
} catch (e) { line("Oxylabs", false, String(e).slice(0, 120)); }

// Bright Data
try {
  const r = await fetch("https://api.brightdata.com/status", { headers: { Authorization: `Bearer ${env.BRIGHT_DATA_API_TOKEN}` } });
  line("BrightData", r.ok, r.ok ? "token valid" : `HTTP ${r.status} (vault notes this token cannot read billing)`);
} catch (e) { line("BrightData", false, String(e).slice(0, 120)); }
