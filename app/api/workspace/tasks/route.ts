import { getRequestUser } from "@/lib/auth-server";
import { getUserPrimaryWorkspace } from "@/lib/onboarding";
import { getOpportunity } from "@/lib/opportunities/store";
import { recheckTrend } from "@/lib/tasks/attribution";
import {
  createQuickTask,
  createTaskFromOpportunity,
  deriveTaskFields,
  listTasks,
  summarizeTasks,
  transitionTask,
  updateTask,
  type TaskAction,
  type TaskStatus,
} from "@/lib/tasks/store";
import { NextResponse } from "next/server";

// API returns derived workflow fields — the UI never recreates rules.

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const { searchParams } = new URL(request.url);
    const filter = (searchParams.get("status") ?? "all") as TaskStatus | "all";
    const { tasks, degraded } = await listTasks(workspace.workspaceId, filter);
    const now = new Date();
    const { tasks: taskSummary, measurements } = summarizeTasks(tasks, now);

    return NextResponse.json({
      degraded,
      summary: taskSummary,
      measurementSummary: measurements,
      tasks: tasks.map((task) => ({
        ...task,
        ...deriveTaskFields(task, now),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load tasks";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const workspace = await getUserPrimaryWorkspace(user.id);
    if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const body = (await request.json()) as {
      action?: string;
      taskId?: string;
      opportunityId?: string;
      notes?: string;
      deadlineAt?: string | null;
      title?: string;
      originSection?: string;
      originLabel?: string;
      originSignature?: string;
      affectedPrompts?: string[];
    };
    const action = String(body.action ?? "");

    if (action === "quick_create") {
      const title = String(body.title ?? "").trim();
      const originSection = String(body.originSection ?? "").trim();
      const originLabel = String(body.originLabel ?? "").trim();
      const originSignature = String(body.originSignature ?? "").trim();
      if (!title || !originSection || !originSignature) {
        return NextResponse.json(
          { error: "title, originSection and originSignature required" },
          { status: 422 }
        );
      }
      const result = await createQuickTask(
        workspace.workspaceId,
        {
          title,
          originSection,
          originLabel: originLabel || title,
          originSignature,
          affectedPrompts: Array.isArray(body.affectedPrompts)
            ? body.affectedPrompts.filter((x): x is string => typeof x === "string").slice(0, 10)
            : [],
          note: body.notes ?? null,
        },
        user.id
      );
      if (!result) {
        return NextResponse.json(
          { error: "Could not create the task — try again. If it keeps failing, the tasks migration may be missing." },
          { status: 503 }
        );
      }
      return NextResponse.json({ task: result.task, existed: result.existed });
    }

    if (action === "create") {
      if (!body.opportunityId) {
        return NextResponse.json({ error: "opportunityId required" }, { status: 422 });
      }
      const opportunity = await getOpportunity(workspace.workspaceId, body.opportunityId);
      if (!opportunity || opportunity.status === "held" || opportunity.status === "archived") {
        return NextResponse.json({ error: "Opportunity not found" }, { status: 404 });
      }
      // "Create task" makes a pending task; scorecard Fixed ships directly.
      const task = await createTaskFromOpportunity(workspace.workspaceId, opportunity, {
        ship: false,
        ownerUserId: user.id,
      });
      if (!task) {
        return NextResponse.json(
          { error: "Task storage unavailable — apply the latest migration" },
          { status: 503 }
        );
      }
      return NextResponse.json({ ok: true, task });
    }

    if (!body.taskId) {
      return NextResponse.json({ error: "taskId required" }, { status: 422 });
    }

    if (action === "update") {
      const result = await updateTask(workspace.workspaceId, body.taskId, {
        notes: body.notes,
        deadlineAt: body.deadlineAt,
      });
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
      return NextResponse.json({ ok: true, task: result.task });
    }

    if (action === "recheck") {
      const result = await recheckTrend(workspace.workspaceId, body.taskId);
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
      return NextResponse.json({ ok: true });
    }

    if (["start", "ship", "unship", "archive"].includes(action)) {
      const result = await transitionTask(
        workspace.workspaceId,
        body.taskId,
        action as TaskAction
      );
      if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
      return NextResponse.json({ ok: true, task: result.task });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 422 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update task";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
