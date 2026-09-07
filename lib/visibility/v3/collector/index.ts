// Browser-collector path (Bright Data). API engines live in ../engines; this folder covers the
// consumer-interface series: dataset scrapers plus the SERP-based AI Overviews.
import { brightDataSerpZone, collectorDatasetId, disabledEngines, isCollectorEnabled } from "../config";
import type { EngineId } from "../constants";

export {
  BRIGHT_DATA_PROGRESS_URL,
  BRIGHT_DATA_REQUEST_URL,
  BRIGHT_DATA_SNAPSHOT_URL,
  BRIGHT_DATA_TRIGGER_URL,
  COLLECTOR_INPUT_URLS,
  COLLECTOR_MAX_SNAPSHOT_BYTES,
  CollectorInputError,
  CollectorNotConfiguredError,
  SNAPSHOT_ID_PATTERN,
  buildCollectorInputs,
  buildSerpUrl,
  buildTriggerUrl,
  fetchCollectorProgress,
  fetchCollectorSnapshot,
  isValidSnapshotId,
  parseSerpAiOverview,
  runSerpAiOverview,
  triggerCollectorJob,
  type CollectorDeps,
  type CollectorTriggerInput,
  type SerpAiOverviewInput,
} from "./client";
export {
  mapSnapshotToJobs,
  recordToAnswer,
  schemaCheck,
  toAdItem,
  toShoppingItem,
  type IngestContext,
  type MapContext,
} from "./ingest";
export {
  handleBrightDataWebhook,
  type BrightDataWebhookDeps,
  type CompleteRunFn,
  type WebhookStore,
} from "./webhook-handler";

/** Token present, engine has a dataset (or the SERP zone for AI Overviews) and is not kill-switched. */
export function isCollectorEngineConfigured(engine: EngineId): boolean {
  if (!isCollectorEnabled()) return false;
  if (disabledEngines().includes(engine)) return false;
  if (engine === "ai_overview") return brightDataSerpZone() !== null;
  return collectorDatasetId(engine) !== null;
}
