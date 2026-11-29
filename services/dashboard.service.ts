// services/dashboard.service.ts
import Task from '@/models/Task';
import Project from '@/models/Project';
import WorkspaceMember from '@/models/WorkspaceMember';
import { getUserProjectIds, getUserWorkspaceIds } from '@/lib/authorization';

/*
Dashboard Analytics Service

Calculates:
- Total tasks
- Completed
- Pending
- Overdue

Stats are scoped to the projects inside workspaces the given
user belongs to — platform-wide counts must never be shown to
individual users.
*/

export async function getDashboardStats(userId: string) {
  const projectIds = await getUserProjectIds(userId);
  const scope = { project: { $in: projectIds } };

  const total = await Task.countDocuments(scope);

  const completed = await Task.countDocuments({
    ...scope,
    status: 'COMPLETED',
  });

  const pending = await Task.countDocuments({
    ...scope,
    status: { $ne: 'COMPLETED' },
  });

  const overdue = await Task.countDocuments({
    ...scope,
    dueDate: { $lt: new Date() },
    status: { $ne: 'COMPLETED' },
  });

  return {
    total,
    completed,
    pending,
    overdue,
  };
}

export interface AttentionTask {
  _id: unknown;
  title: string;
  status: string;
  priority: string;
  dueDate?: Date;
  project?: { _id?: unknown; name?: string; workspace?: unknown } | null;
  assignee?: { _id?: unknown; name?: string } | null;
}

export interface DashboardData {
  stats: { total: number; completed: number; pending: number; overdue: number };
  projects: number;
  members: number;
  attention: AttentionTask[];
  primaryWorkspaceId: string | null;
}

const DUE_SOON_DAYS = 7;
const ATTENTION_LIMIT = 8;

/*
 * Everything the dashboard needs in one pass. Resolves the user's
 * workspace scope ONCE, then derives project ids and runs all counts
 * + the attention query in parallel — no duplicate scope lookups.
 */
export async function getDashboardData(userId: string): Promise<DashboardData> {
  const workspaceIds = await getUserWorkspaceIds(userId);

  const projectDocs = workspaceIds.length
    ? await Project.find({ workspace: { $in: workspaceIds } }).select('_id').lean()
    : [];
  const projectIds = projectDocs.map((p) => String(p._id));
  const taskScope = { project: { $in: projectIds } };

  const now = new Date();
  const soon = new Date(now.getTime() + DUE_SOON_DAYS * 24 * 60 * 60 * 1000);

  const [total, completed, pending, overdue, projectCount, memberCount, attention] =
    await Promise.all([
      Task.countDocuments(taskScope),
      Task.countDocuments({ ...taskScope, status: 'COMPLETED' }),
      Task.countDocuments({ ...taskScope, status: { $ne: 'COMPLETED' } }),
      Task.countDocuments({
        ...taskScope,
        dueDate: { $lt: now },
        status: { $ne: 'COMPLETED' },
      }),
      Project.countDocuments({ workspace: { $in: workspaceIds } }),
      WorkspaceMember.countDocuments({ workspace: { $in: workspaceIds } }),
      Task.find({
        ...taskScope,
        status: { $ne: 'COMPLETED' },
        $or: [
          { dueDate: { $lt: now } },
          { dueDate: { $gte: now, $lte: soon } },
        ],
      })
        .populate({ path: 'project', select: 'name workspace' })
        .populate({ path: 'assignee', select: 'name' })
        .sort({ dueDate: 1 })
        .limit(ATTENTION_LIMIT)
        .lean(),
    ]);

  return {
    stats: { total, completed, pending, overdue },
    projects: projectCount,
    members: memberCount,
    attention: attention as AttentionTask[],
    primaryWorkspaceId: workspaceIds[0] ?? null,
  };
}
