import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { ENGINE_IDS, ENGINE_LABELS } from "@/lib/visibility/v3/constants";
import { defaultDeps } from "@/lib/visibility/v3/deps";
import { engineAvailability } from "@/lib/visibility/v3/kill-switch";
import { loadWorkspaceRoster } from "@/lib/visibility/v3/roster";
import { NextResponse } from "next/server";

/* Engine status for the Alerts panel: server-wide availability (kill switch, keys, datasets)
   next to what this workspace is entitled to. Nothing here is secret; a missing key is
   reported as "not_configured", never as which key. */

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const availability = engineAvailability();
    const deps = defaultDeps();
    if (!deps.supabase) return NextResponse.json({ error: "Service not configured" }, { status: 503 });
    const roster = await loadWorkspaceRoster(workspace.workspaceId, deps);

    return NextResponse.json({
      engines: ENGINE_IDS.map((id) => ({ id, label: ENGINE_LABELS[id], availability: availability[id] })),
      roster: {
        plan: roster.plan,
        market: roster.market,
        markets: roster.markets,
        language: roster.language,
        collectorOptOut: roster.collectorOptOut,
        entitledEngines: roster.entitledEngines,
        disabledEngines: roster.disabledEngines,
        availableAddons: roster.availableAddons,
        unconfiguredEngines: roster.unconfiguredEngines,
        optedOutEngines: roster.optedOutEngines,
      },
    });
  } catch {
    return NextResponse.json({ error: "Engine status temporarily unavailable" }, { status: 503 });
  }
}
