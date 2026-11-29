// services/activity.service.ts

import Activity, { ActivityCategory } from '@/models/Activity';
import { getUserWorkspaceIds } from '@/lib/authorization';
import logger from '@/lib/logger';

export interface ActivityInput {
  workspace?: string;
  project?: string;
  task?: string;
  user?: string;
  category?: ActivityCategory;
  action: string;
  message: string;
  resourceName?: string;
}

export async function createActivity(data: ActivityInput) {
  return Activity.create(data);
}

/*
 * Fire-and-forget activity recording. Activity logging must NEVER
 * break the request that triggered it — errors are logged and
 * swallowed.
 */
export function recordActivity(data: ActivityInput): void {
  // Deferred + fully caught: covers async rejections AND synchronous
  // throws (e.g. mocked models), so logging can never break a request.
  void Promise.resolve()
    .then(() => Activity.create(data))
    .catch((err) => {
      logger.warn({ err }, 'Failed to record activity');
    });
}

// Human-readable task status for activity messages:
// IN_PROGRESS → "In Progress", REVIEW → "In Review", etc.
export function formatTaskStatus(status: string): string {
  const labels: Record<string, string> = {
    TODO: 'To Do',
    IN_PROGRESS: 'In Progress',
    REVIEW: 'In Review',
    COMPLETED: 'Completed',
  };
  if (labels[status]) return labels[status];
  return status
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export async function getActivities(task: string) {
  return Activity.find({ task }).populate({ path: 'user', select: '_id name email avatar' }).sort({ createdAt: -1 });
}

const ACTOR_POPULATE = { path: 'user', select: '_id name avatar' };

/*
 * Workspace-scoped feed: newest first, offset pagination.
 * `workspaceIds` is an array so the dashboard can aggregate across
 * every workspace the user belongs to with a single indexed query.
 */
export async function getActivitiesByWorkspaces(
  workspaceIds: string[],
  { skip = 0, limit = 20 }: { skip?: number; limit?: number } = {},
) {
  if (workspaceIds.length === 0) return { items: [], total: 0 };

  const filter = { workspace: { $in: workspaceIds } };
  const [items, total] = await Promise.all([
    Activity.find(filter)
      .populate(ACTOR_POPULATE)
      .populate({ path: 'project', select: 'name' })
      .populate({ path: 'workspace', select: 'name' })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Activity.countDocuments(filter),
  ]);

  return { items, total };
}

// Dashboard feed: activities across all workspaces the user can see.
export async function getActivityFeedForUser(
  userId: string,
  { page = 1, limit = 20 }: { page?: number; limit?: number } = {},
) {
  const workspaceIds = await getUserWorkspaceIds(userId);
  return getActivitiesByWorkspaces(workspaceIds, {
    skip: (page - 1) * limit,
    limit,
  });
}
