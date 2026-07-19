// Google search-volume anchor — SEAM ONLY in V1 (founder decision: Google Ads
// MCC account deferred). While the seam returns "pending", the Discovery
// Signal Score renormalizes over the available sources and the UI labels
// volume as "Not connected". Switch-on (documented in prompt-discovery/README):
// create the ClerAEO Google Ads Manager account, obtain an API developer
// token, set the env keys, and implement the Keyword Planner lookup below —
// nothing else in the pipeline changes.

export type VolumeTier =
  | "100M+"
  | "10M-100M"
  | "1M-10M"
  | "100K-1M"
  | "10K-100K"
  | "1K-10K"
  | "100-1K"
  | "0-100"
  | "no_data";

export const VOLUME_TIER_POINTS: Record<VolumeTier, number> = {
  "100M+": 50,
  "10M-100M": 45,
  "1M-10M": 40,
  "100K-1M": 30,
  "10K-100K": 20,
  "1K-10K": 10,
  "100-1K": 5,
  "0-100": 0,
  no_data: 0,
};

export const VOLUME_MAX_POINTS = 50;

export function volumeConnected(): boolean {
  return false; // flips when the Keyword Planner lookup below is implemented
}

export async function getVolumeTier(
  _query: string,
  _locale: string
): Promise<VolumeTier | "pending"> {
  // V1: Google Ads MCC not connected — every lookup is "pending".
  return "pending";
}
