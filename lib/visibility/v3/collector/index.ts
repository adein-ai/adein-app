// Browser-collector path (Bright Data). API engines live in ../engines; this folder covers the
// consumer-interface series: dataset scrapers plus the SERP-based AI Overviews.
import { brightDataSerpZone, collectorDatasetId, collectorVendorFor, disabledEngines, isCollectorEnabled } from "../config";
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
/**
 * Is this engine collectable right now?
 *
 * Asks the vendor that will actually serve it. Before this was vendor-aware it tested Bright
 * Data's dataset id for every engine, so ChatGPT reported "configured" on a Bright Data token
 * while its runs submitted to Oxylabs and failed on missing credentials.
 */
export function isCollectorEngineConfigured(engine: EngineId, market?: string): boolean {
  if (!isCollectorEnabled()) return false;
  if (disabledEngines().includes(engine)) return false;
  return collectorVendorFor(engine, market) !== null;
}
