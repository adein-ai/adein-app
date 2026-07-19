import { getRequestUser } from "@/lib/auth-server";
import { getVerificationState, verifyDomain } from "@/lib/domain-verification";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { NextResponse } from "next/server";

export const maxDuration = 30;

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const state = await getVerificationState(workspace.workspaceId);
    if (!state) {
      return NextResponse.json({ error: "Brand profile not found" }, { status: 404 });
    }
    return NextResponse.json(state);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load verification";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const result = await verifyDomain(workspace.workspaceId);
    if (!result.verified) {
      return NextResponse.json({ verified: false, error: result.error }, { status: 409 });
    }
    return NextResponse.json({ verified: true, method: result.method });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
