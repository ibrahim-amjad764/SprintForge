// app/api/activities/route.ts
import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { getActivities, getActivitiesByWorkspaces } from '@/services/activity.service';
import { parsePaginationParams } from '@/lib/pagination';
import { successResponse, errorResponse } from '@/utils/response';
import { requireSession } from '@/lib/session';
import { getMembershipForTask, getWorkspaceMembership } from '@/lib/authorization';
import { apiError } from '@/utils/error-handler';

/*
 Activity API

 GET ?task=<id>          → task-scoped activity (legacy, unchanged)
 GET ?workspace=<id>     → workspace-scoped feed, paginated
                           (?page=&limit=; default page 1, limit 20)
*/

export async function GET(request: NextRequest) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;
    const userId = auth.user.userId;

    await connectDB();
    const sp = request.nextUrl.searchParams;
    const task = sp.get('task');
    const workspace = sp.get('workspace');

    if (workspace) {
      // IDOR: user must be a member of the workspace
      if (!(await getWorkspaceMembership(workspace, userId))) {
        return errorResponse('Forbidden', 403);
      }

      const parsed = parsePaginationParams(sp);
      if ('error' in parsed) {
        return errorResponse(parsed.error, 400);
      }

      const result = await getActivitiesByWorkspaces([workspace], {
        skip: parsed.skip,
        limit: parsed.limit,
      });
      return successResponse({
        items: result.items,
        total: result.total,
        page: parsed.page,
        limit: parsed.limit,
        hasMore: parsed.skip + result.items.length < result.total,
      });
    }

    if (!task) {
      return errorResponse('Task or workspace required');
    }

    // IDOR: user must be a member of the workspace owning the task
    if (!(await getMembershipForTask(task, userId))) {
      return errorResponse('Forbidden', 403);
    }

    const activities = await getActivities(task);

    return successResponse(activities);
  } catch (error) {
    return apiError(error, 'Server error');
  }
}
