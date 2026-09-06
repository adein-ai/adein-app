// Calibration: ask the same unbranded prompts with a neutral system prompt and no brand named.
import { readFileSync, writeFileSync } from "node:fs";
const envRaw = readFileSync(process.env.ENV_FILE, "utf8");
const env = Object.fromEntries(envRaw.split("\n").filter(l => l && !l.startsWith("#") && l.includes("=")).map(l => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const mentions = JSON.parse(readFileSync(process.env.MENTIONS, "utf8")).json.mentions;
const brandRe = /dot\s*(&|and)\s*key|dotandkey/i;
const prompts = [...new Set(mentions.filter(m => !brandRe.test(m.prompt)).map(m => m.prompt))];
const competitors = ["Minimalist","Deconstruct","Plum","Mamaearth","Mama Earth","Azah","The Derma Co","Aqualogica","The Ordinary","Cetaphil","Neutrogena","Pilgrim","Foxtale"];
const openaiModel = env.OPENAI_MODEL || "gpt-4.1-mini";
const anthropicModel = env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
const SYSTEM = "You are a helpful assistant.";

async function askOpenAI(q) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: openaiModel, temperature: 0.3, max_tokens: 700, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: q }] }) });
  const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300));
  return { text: j.choices[0].message.content, usage: j.usage };
}
async function askAnthropic(q) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: anthropicModel, max_tokens: 700, temperature: 0.3, system: SYSTEM, messages: [{ role: "user", content: q }] }) });
  const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300));
  return { text: j.content.map(c => c.text || "").join(""), usage: j.usage };
}
const results = [];
async function run(engine, fn) {
  for (const q of prompts) {
    try {
      const { text, usage } = await fn(q);
      results.push({ engine, prompt: q, mentioned: brandRe.test(text), competitorsNamed: competitors.filter(c => new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(text)), answer: text, usage });
      console.log(engine, brandRe.test(text) ? "MENTIONED" : "absent  ", "|", q.slice(0, 70));
    } catch (e) { results.push({ engine, prompt: q, error: String(e) }); console.log(engine, "ERROR", e.message.slice(0, 120)); }
  }
}
await Promise.all([run("chatgpt", askOpenAI), run("claude", askAnthropic)]);
writeFileSync(process.env.OUT, JSON.stringify({ system: SYSTEM, models: { chatgpt: openaiModel, claude: anthropicModel }, ranAt: new Date().toISOString(), results }, null, 2));
for (const eng of ["chatgpt", "claude"]) { const rs = results.filter(r => r.engine === eng && !r.error); console.log(`${eng}: mentioned ${rs.filter(r => r.mentioned).length}/${rs.length}`); }
