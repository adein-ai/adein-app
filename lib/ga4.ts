import { createSign } from "crypto";

// GA4 Data API via service account (no OAuth, no new deps).
// The user adds our service-account email as a Viewer on their GA4 property
// and pastes the numeric property ID. Credential: env GA4_SERVICE_ACCOUNT_JSON.

export const AI_SOURCES = [
  "chatgpt.com",
  "chat.openai.com",
  "perplexity.ai",
  "gemini.google.com",
  "bard.google.com",
  "copilot.microsoft.com",
  "claude.ai",
  "you.com",
  "phind.com",
  "chat.deepseek.com",
] as const;

export type Ga4ErrorState = "not_configured" | "no_access" | "bad_property" | "api_error";

export interface Ga4Traffic {
  visits: number;
  users: number;
  previousVisits: number | null;
  momChangePct: number | null;
  trafficSharePct: number | null;
  bySource: Array<{ source: string; visits: number }>;
  /** AI visits per day, oldest first, covering this window and the previous one (61 days).
   *  Absent on payloads cached before it shipped. GA4 omits zero days; they are filled as 0. */
  daily?: Array<{ date: string; visits: number }>;
  /** Pages AI-referred visitors land on (top 8, 30d). */
  topPages: Array<{ page: string; visits: number }>;
  matchedSources: string[];
  unknownAiLikeSources: string[];
  fetchedAt: string;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

function loadServiceAccount(): ServiceAccount | null {
  const raw = process.env.GA4_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount;
    if (!parsed.client_email || !parsed.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function ga4ServiceAccountEmail(): string | null {
  return loadServiceAccount()?.client_email ?? null;
}

let tokenCache: { token: string; expiresAt: number } | null = null;

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function getGa4AccessToken(): Promise<string | null> {
  const account = loadServiceAccount();
  if (!account) return null;
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = base64url(signer.sign(account.private_key));
  const assertion = `${header}.${claims}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 - 300_000,
  };
  return tokenCache.token;
}

interface RunReportRow {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}

async function runReport(
  token: string,
  propertyId: string,
  body: Record<string, unknown>
): Promise<{ rows: RunReportRow[] } | { error: Ga4ErrorState }> {
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );
  if (res.status === 403) return { error: "no_access" };
  if (res.status === 404 || res.status === 400) return { error: "bad_property" };
  if (!res.ok) return { error: "api_error" };
  const data = (await res.json()) as { rows?: RunReportRow[] };
  return { rows: data.rows ?? [] };
}

export function matchesAiSource(source: string): boolean {
  const s = source.toLowerCase();
  return AI_SOURCES.some((ai) => s === ai || s.endsWith(`.${ai}`) || s.includes(ai));
}

/** Heuristic for registry maintenance: AI-looking sources we don't match yet. */
function looksAiLike(source: string): boolean {
  return /gpt|ai\b|copilot|gemini|claude|perplexity|chat/i.test(source);
}

export async function fetchAiTraffic(
  propertyId: string
): Promise<Ga4Traffic | { error: Ga4ErrorState }> {
  const token = await getGa4AccessToken();
  if (!token) return { error: "not_configured" };

  const bySourceBody = (start: string, end: string) => ({
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: "sessionSource" }],
    metrics: [{ name: "sessions" }, { name: "totalUsers" }],
    limit: 250,
  });

  const aiFilter = {
    orGroup: {
      expressions: AI_SOURCES.map((source) => ({
        filter: {
          fieldName: "sessionSource",
          stringFilter: { matchType: "CONTAINS", value: source, caseSensitive: false },
        },
      })),
    },
  };

  const [current, previous, totals, pages, daily] = await Promise.all([
    runReport(token, propertyId, bySourceBody("30daysAgo", "today")),
    runReport(token, propertyId, bySourceBody("60daysAgo", "31daysAgo")),
    runReport(token, propertyId, {
      dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
      metrics: [{ name: "sessions" }],
    }),
    runReport(token, propertyId, {
      dateRanges: [{ startDate: "30daysAgo", endDate: "today" }],
      dimensions: [{ name: "landingPagePlusQueryString" }, { name: "sessionSource" }],
      metrics: [{ name: "sessions" }],
      // Server-side AI-source filter: without it, page×source cardinality on a
      // real site blows past any limit and the tiny AI rows are what gets dropped.
      dimensionFilter: {
        orGroup: {
          expressions: AI_SOURCES.map((source) => ({
            filter: {
              fieldName: "sessionSource",
              stringFilter: { matchType: "CONTAINS", value: source, caseSensitive: false },
            },
          })),
        },
      },
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 500,
    }),
    runReport(token, propertyId, {
      dateRanges: [{ startDate: "60daysAgo", endDate: "today" }],
      dimensions: [{ name: "date" }, { name: "sessionSource" }],
      metrics: [{ name: "sessions" }],
      dimensionFilter: aiFilter,
      limit: 10000,
    }),
  ]);
  if ("error" in current) return current;

  const bySource: Array<{ source: string; visits: number }> = [];
  const matchedSources: string[] = [];
  const unknownAiLikeSources: string[] = [];
  let visits = 0;
  let users = 0;
  for (const row of current.rows) {
    const source = String(row.dimensionValues?.[0]?.value ?? "");
    const sessions = Number(row.metricValues?.[0]?.value ?? 0);
    const rowUsers = Number(row.metricValues?.[1]?.value ?? 0);
    if (matchesAiSource(source)) {
      visits += sessions;
      users += rowUsers;
      bySource.push({ source, visits: sessions });
      matchedSources.push(source);
    } else if (looksAiLike(source) && sessions > 0) {
      unknownAiLikeSources.push(source);
    }
  }

  let previousVisits: number | null = null;
  if (!("error" in previous)) {
    previousVisits = previous.rows
      .filter((row) => matchesAiSource(String(row.dimensionValues?.[0]?.value ?? "")))
      .reduce((sum, row) => sum + Number(row.metricValues?.[0]?.value ?? 0), 0);
  }
  const momChangePct =
    previousVisits !== null && previousVisits > 0
      ? Math.round(((visits - previousVisits) / previousVisits) * 100)
      : null;

  let trafficSharePct: number | null = null;
  if (!("error" in totals)) {
    const totalSessions = totals.rows.reduce(
      (sum, row) => sum + Number(row.metricValues?.[0]?.value ?? 0),
      0
    );
    if (totalSessions > 0) {
      trafficSharePct = Math.round((visits / totalSessions) * 1000) / 10;
    }
  }

  const pageTotals = new Map<string, number>();
  if (!("error" in pages)) {
    for (const row of pages.rows) {
      const source = String(row.dimensionValues?.[1]?.value ?? "");
      if (!matchesAiSource(source)) continue;
      const page = String(row.dimensionValues?.[0]?.value ?? "").split("?")[0] || "/";
      pageTotals.set(page, (pageTotals.get(page) ?? 0) + Number(row.metricValues?.[0]?.value ?? 0));
    }
  }
  const topPages = [...pageTotals.entries()]
    .map(([page, pageVisits]) => ({ page, visits: pageVisits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 8);

  return {
    visits,
    users,
    previousVisits,
    daily: "error" in daily ? undefined : buildDailySeries(daily.rows),
    momChangePct,
    trafficSharePct,
    bySource: bySource.sort((a, b) => b.visits - a.visits),
    topPages,
    matchedSources,
    unknownAiLikeSources: unknownAiLikeSources.slice(0, 10),
    fetchedAt: new Date().toISOString(),
  };
}

/** GA4 "date" rows (YYYYMMDD × source) → one AI-visit total per day over the last 61 days, zero-filled. */
export function buildDailySeries(rows: RunReportRow[], now: Date = new Date()): Array<{ date: string; visits: number }> {
  const byDay = new Map<string, number>();
  for (const row of rows) {
    const raw = String(row.dimensionValues?.[0]?.value ?? "");
    const source = String(row.dimensionValues?.[1]?.value ?? "");
    if (!/^\d{8}$/.test(raw) || !matchesAiSource(source)) continue;
    const key = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    byDay.set(key, (byDay.get(key) ?? 0) + Number(row.metricValues?.[0]?.value ?? 0));
  }
  const out: Array<{ date: string; visits: number }> = [];
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = 60; i >= 0; i--) {
    const key = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ date: key, visits: byDay.get(key) ?? 0 });
  }
  return out;
}
