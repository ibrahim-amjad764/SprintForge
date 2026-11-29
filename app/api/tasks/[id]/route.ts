// app/api/tasks/[id]/route.ts

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { updateTask, deleteTask } from "@/services/task.service";
import { recordActivity, formatTaskStatus } from "@/services/activity.service";
import { successResponse, errorResponse } from "@/utils/response";
import { requireSession } from "@/lib/session";
import { getMembershipForTask, canWriteWorkspace } from "@/lib/authorization";
import { revalidatePath } from "next/cache";
import { apiError } from '@/utils/error-handler';

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;
    const userId = auth.user.userId;

    await connectDB();

    const body = await request.json();
    const { id } = await context.params;

    // IDOR+RBAC: write-capable member of the task's workspace required
    const membership = await getMembershipForTask(id, userId);
    if (!membership || !canWriteWorkspace(membership.role)) {
      return errorResponse("Forbidden", 403);
    }

    const task = await updateTask(id, body);

    const status = typeof body.status === "string" ? body.status : null;
    const action =
      status === "COMPLETED" ? "completed" : body.assignee ? "assigned" : "updated";
    const message =
      status === "COMPLETED"
        ? `completed task "${task.title}"`
        : body.assignee
          ? `assigned task "${task.title}"`
          : status
            ? `moved task "${task.title}" to ${formatTaskStatus(status)}`
            : `updated task "${task.title}"`;

    recordActivity({
      workspace: membership.workspaceId,
      project: task.project ? String(task.project) : undefined,
      task: id,
      user: userId,
      category: "task",
      action,
      message,
      resourceName: task.title,
    });

    // Revalidate project pages when task status changes
    if (body.status || body.project) {
      const projectId = body.project || task.project;
      if (projectId) {
        revalidatePath(`/workspace/*/projects/${projectId}`);
        revalidatePath(`/workspace/*/projects/${projectId}/board`);
        revalidatePath(`/workspace/*/projects/${projectId}/tasks`);
        revalidatePath(`/workspace/*/projects`); // Revalidate projects list
      }
    }

    return successResponse(task, "Task updated");
  } catch (error) {
    return apiError(error, 'Update failed');
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;
    const userId = auth.user.userId;

    await connectDB();
    const { id } = await context.params;

    // IDOR+RBAC: write-capable member of the task's workspace required
    const membership = await getMembershipForTask(id, userId);
    if (!membership || !canWriteWorkspace(membership.role)) {
      return errorResponse("Forbidden", 403);
    }

    const task = await deleteTask(id);

    recordActivity({
      workspace: membership.workspaceId,
      project: task?.project ? String(task.project) : undefined,
      task: id,
      user: userId,
      category: "task",
      action: "deleted",
      message: `deleted task "${task?.title ?? "Untitled"}"`,
      resourceName: task?.title,
    });

    // Revalidate project pages when task is deleted
    if (task && task.project) {
      revalidatePath(`/workspace/*/projects/${task.project}`);
      revalidatePath(`/workspace/*/projects/${task.project}/board`);
      revalidatePath(`/workspace/*/projects/${task.project}/tasks`);
      revalidatePath(`/workspace/*/projects`); // Revalidate projects list
    }

    return successResponse(null, "Task deleted");
  } catch (error) {
    return apiError(error, 'Delete failed');
  }
}
