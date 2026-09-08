import { localEnv } from "../scan-v3-verification/local-env.mjs";
const cfg = localEnv({ vendors: true });
const { createClient } = await import("@supabase/supabase-js");
const admin = createClient(cfg.API_URL, cfg.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data } = await admin.from("visibility_runs").select("vendor_job_id,deadline_at")
  .eq("workspace_id", "8393f92c-dc67-4dea-83dc-358b38427974").eq("engine", "claude");
for (const r of data ?? []) {
  if (!r.vendor_job_id) { console.log("no batch id yet"); continue; }
  const res = await fetch(`https://api.anthropic.com/v1/messages/batches/${r.vendor_job_id}`, {
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
  });
  const j = await res.json();
  console.log(`${r.vendor_job_id}: ${j.processing_status} counts=${JSON.stringify(j.request_counts)} deadline=${r.deadline_at}`);
}
