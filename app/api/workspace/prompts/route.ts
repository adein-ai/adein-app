import { getRequestUser } from "@/lib/auth-server";
import { requireEntitlement } from "@/lib/billing/entitlements";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import {
  addWorkspacePrompt,
  deleteWorkspacePrompt,
  listWorkspacePrompts,
  swapWorkspacePrompt,
} from "@/lib/workspace-prompts";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspace = await getUserPrimaryWorkspace(user.id);
  if (!workspace) {
    return NextResponse.json({ prompts: [] });
  }

  const prompts = await listWorkspacePrompts(workspace.workspaceId, user.id);
  return NextResponse.json({ prompts });
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const entitlementError = await requireEntitlement(workspace.workspaceId, "add_prompt");
    if (entitlementError) {
      return NextResponse.json(entitlementError, { status: 402 });
    }

    const body = (await request.json()) as {
      promptText?: string;
      action?: string;
      retirePromptId?: string;
      candidateId?: string;
    };

    if (body.action === "swap") {
      const retirePromptId = String(body.retirePromptId ?? "").trim();
      const candidateId = String(body.candidateId ?? "").trim();
      if (!retirePromptId || !candidateId) {
        return NextResponse.json(
          { error: "retirePromptId and candidateId are required" },
          { status: 400 }
        );
      }
      const prompt = await swapWorkspacePrompt(
        workspace.workspaceId,
        user.id,
        retirePromptId,
        candidateId
      );
      return NextResponse.json({ ok: true, prompt });
    }

    const promptText = String(body.promptText ?? "").trim();
    const prompt = await addWorkspacePrompt(
      workspace.workspaceId,
      user.id,
      promptText
    );

    return NextResponse.json({ ok: true, prompt });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add prompt";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const promptId = searchParams.get("id")?.trim() ?? "";
    if (!promptId) {
      return NextResponse.json({ error: "Prompt id is required" }, { status: 400 });
    }

    await deleteWorkspacePrompt(workspace.workspaceId, user.id, promptId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete prompt";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
