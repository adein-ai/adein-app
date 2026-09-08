import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const { createClient } = await import("@supabase/supabase-js");
const { analyseAnswer } = await import("../../lib/visibility/v3/analysis/index.ts");
const { loadBrandContext } = await import("../../lib/visibility/v3/brand-context.ts");
const { defaultDeps } = await import("../../lib/visibility/v3/deps.ts");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const deps = defaultDeps({ supabase: admin, extraTickJobs: [] });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
const { data } = await admin.from("visibility_raw_answers").select("*").eq("id", "dc5f03a6-5d2a-465f-8e3d-c15c028df1f7").single();
const brand = await loadBrandContext(WS, deps);
try {
  const r = await analyseAnswer(
    { status: data.status, prompt_text: data.prompt_text, answer_text: data.answer_text, citations: data.citations ?? [], shopping: data.shopping ?? [], ads: data.ads ?? [], engine: data.engine },
    brand, {}
  );
  console.log("ANALYSIS OK:", JSON.stringify({ status: r.status, mentioned: r.brandMentioned, position: r.brandPosition, error: r.error, spans: r.mentionSpans.length }));
} catch (e) {
  console.log("ANALYSIS THREW:", String(e).slice(0, 400));
}
