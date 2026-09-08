import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const env = parseEnv(readFileSync(".env.local", "utf8"));
const H = { Authorization: "Basic " + Buffer.from(`${env.OXYLABS_USERNAME}:${env.OXYLABS_PASSWORD}`).toString("base64"), "Content-Type": "application/json" };
for (const source of ["copilot", "microsoft_copilot", "bing_copilot", "gemini", "google_ai_mode", "google_ai_overview", "perplexity"]) {
  const res = await fetch("https://data.oxylabs.io/v1/queries", {
    method: "POST", headers: H,
    body: JSON.stringify({ source, prompt: "test prompt", query: "test prompt", geo_location: "India", parse: true }),
  });
  const b = await res.json().catch(() => ({}));
  console.log(`${source.padEnd(20)} -> ${res.status} ${res.ok ? "ACCEPTED" : String(b.message ?? JSON.stringify(b)).slice(0, 90)}`);
}
