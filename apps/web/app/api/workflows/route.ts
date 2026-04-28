import { recordAuditEvent } from "@/lib/audit-log";
import { resolveActingUserId } from "@/lib/session";
import { applyWorkflowTaskStatus, getWorkspaceSnapshot } from "@/lib/workspace-store";
import {
  canUserUpdateWorkflowTask,
  getVisibleWorkflowTasks,
  isWorkflowPatchBody
} from "@nexusref/domain";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId") ?? undefined;
  const folderId = url.searchParams.get("folderId") ?? undefined;
  const resolved = await resolveActingUserId(request, url.searchParams.get("userId"));
  const userId = resolved.length > 0 ? resolved : undefined;

  return Response.json({
    tasks: getVisibleWorkflowTasks(await getWorkspaceSnapshot(), { projectId, folderId, userId })
  });
}

export async function PATCH(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);
  const body = { ...partial, userId: resolvedUserId } as unknown;

  if (!isWorkflowPatchBody(body)) {
    return Response.json(
      { error: "Body must include taskId, userId, and a valid workflow status." },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();
  const task = snapshot.workflowTasks.find((item) => item.id === body.taskId);

  if (!task) {
    return Response.json({ error: "Workflow task not found." }, { status: 404 });
  }

  if (!canUserUpdateWorkflowTask(snapshot, body.userId, task)) {
    return Response.json({ error: "You cannot update this task in the current access context." }, { status: 403 });
  }

  try {
    await applyWorkflowTaskStatus(body.taskId, body.status);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to update task." },
      { status: 400 }
    );
  }

  await recordAuditEvent({
    tenantId: task.tenantId,
    userId: body.userId,
    action: "workflow.status_changed",
    entityType: "workflow_task",
    entityId: task.id,
    metadata: { from: task.status, to: body.status, title: task.title }
  });

  return Response.json({
    task: {
      ...task,
      status: body.status
    }
  });
}
