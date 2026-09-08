import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const WS = "8393f92c-dc67-4dea-83dc-358b38427974";
for (const id of ["cbc5d26b-7217-4585-819c-b83cd18fd668", "dc5f03a6-5d2a-465f-8e3d-c15c028df1f7"]) {
  const { data: raw } = await admin.from("visibility_raw_answers").select("id,run_id,prompt_hash,prompt_id").eq("id", id).single();
  const { error } = await admin.from("visibility_analyses").insert({
    workspace_id: WS, raw_answer_id: raw.id, run_id: raw.run_id,
    analysis_version: "probe-test", status: "ok", brand_mentioned: false,
    brand_position: null, brand_sentiment: null, prose_mention: false,
    card_presence: false, citation_presence: false, citation_verified: false,
    indeterminate: false, answer_type: "list", brands: [], competitor_names: [],
    mention_spans: [], deterministic_hits: {}, model: "probe", cost_usd: 0, error: null,
  });
  console.log(id.slice(0, 8), error ? `INSERT ERROR: ${error.code} ${error.message}` : "insert OK");
  if (!error) await admin.from("visibility_analyses").delete().eq("raw_answer_id", raw.id).eq("analysis_version", "probe-test");
}
