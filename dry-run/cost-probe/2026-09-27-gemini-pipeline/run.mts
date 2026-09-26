// Controlled Gemini check through the production Bright Data code path (trigger -> snapshot -> ingest).
import { writeFileSync } from "node:fs";
import { methodFor } from "../../../lib/visibility/v3/roster";
import { collectorVendorFor } from "../../../lib/visibility/v3/config";
import { triggerCollectorJob, fetchCollectorSnapshot } from "../../../lib/visibility/v3/collector/client";
import { mapSnapshotToJobs } from "../../../lib/visibility/v3/collector/ingest";

const prompts = ["best vitamin C serum for oily skin in India", "which sunscreen brands do dermatologists recommend in India"];
const jobs = prompts.map((p, i) => ({ promptId: `T${i + 1}`, promptText: p, promptHash: `t${i}`, isBranded: false }));
const roster = { collectorOptOut: false, market: "IN" };
console.log("routing onboarding:", methodFor("gemini", "onboarding", roster), "| on_demand:", methodFor("gemini", "on_demand", roster), "| scheduled:", methodFor("gemini", "scheduled", roster), "| vendor:", collectorVendorFor("gemini", "IN"));
const t0 = Date.now();
const { vendorJobId } = await triggerCollectorJob({ engine: "gemini", jobs, market: "IN", language: "en" });
console.log("snapshot", vendorJobId);
let records = null;
while (!records && Date.now() - t0 < 480_000) {
  await new Promise((r) => setTimeout(r, 15_000));
  records = await fetchCollectorSnapshot(vendorJobId).catch(() => null);
}
if (!records) { console.log("TIMEOUT after 8 min"); process.exit(1); }
const mapped = mapSnapshotToJobs(records, jobs, { engine: "gemini", market: "IN", language: "en", vendorJobId });
console.log(`delivered in ${Math.round((Date.now() - t0) / 1000)}s`);
for (const { job, answer } of mapped) {
  console.log(`\n[${job.promptId}] ${job.promptText}\n  status=${answer?.status} error=${answer?.error ?? "none"} model=${answer?.model} chars=${answer?.answerText?.length ?? 0} citations=${answer?.citations?.length ?? 0} searchMode=${answer?.searchMode}\n  ${answer?.answerText?.slice(0, 200).replace(/\n/g, " ")}`);
}
writeFileSync(new URL("./result.json", "file://" + process.cwd() + "/dry-run/cost-probe/2026-09-27-gemini-pipeline/"), JSON.stringify(mapped, null, 2));
