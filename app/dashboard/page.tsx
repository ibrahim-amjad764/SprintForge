// app/dashboard/page.tsx
import { Suspense } from 'react';
import Link from 'next/link';
import MainLayout from '@/components/layout/MainLayout';
import { connectDB } from '@/lib/db';
import { getDashboardData } from '@/services/dashboard.service';
import { getActivityFeedForUser } from '@/services/activity.service';
import { requirePageUserId } from '@/lib/page-guards';
import Dashboard from '@/components/dashboard/Dashboard';
import type { AttentionItem } from '@/components/dashboard/NeedsAttention';
import CheckoutReturnNotice from '@/components/billing/CheckoutReturnNotice';

export default async function DashboardPage() {
  await connectDB();

  const userId = await requirePageUserId();
  const [dashboard, activityFeed] = await Promise.all([
    getDashboardData(userId),
    getActivityFeedForUser(userId, { page: 1, limit: 20 }),
  ]);

  const activities = activityFeed.items.map((a) => {
    // `user`/`project`/`workspace` are populated at runtime but typed
    // as ObjectIds — normalize each defensively.
    const actor = a.user as unknown as { name?: string; avatar?: string } | null;
    const project = a.project as unknown as { name?: string } | null;
    const workspace = a.workspace as unknown as { name?: string } | null;
    return {
      id: String(a._id),
      category: a.category ?? 'task',
      message: a.message,
      actorName: actor?.name ?? null,
      actorAvatar: actor?.avatar ?? null,
      context: project?.name ?? workspace?.name ?? null,
      createdAt: a.createdAt ? a.createdAt.toISOString() : '',
    };
  });

  const now = new Date();
  const attention: AttentionItem[] = dashboard.attention.map((t) => {
    const project = t.project ?? null;
    const assignee = t.assignee ?? null;
    const projectId = project?._id ? String(project._id) : null;
    const workspaceId = project?.workspace ? String(project.workspace) : null;
    const taskId = String(t._id);
    const href =
      projectId && workspaceId
        ? `/workspace/${workspaceId}/projects/${projectId}/tasks/${taskId}`
        : null;
    return {
      id: taskId,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      href,
      projectName: project?.name ?? null,
      assigneeName: assignee?.name ?? null,
      isMe: assignee?._id != null && String(assignee._id) === userId,
      isOverdue: !!t.dueDate && new Date(t.dueDate) < now,
    };
  });

  const workspaceBase = dashboard.primaryWorkspaceId
    ? `/workspace/${dashboard.primaryWorkspaceId}`
    : null;

  return (
    <MainLayout>
      <div>
        <Suspense fallback={null}>
          <CheckoutReturnNotice />
        </Suspense>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
              Overview
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
          </div>
          <Link
            href="/workspace/new"
            className="btn-sheen rounded-lg bg-gradient-to-r from-blue-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-glow"
          >
            Create Workspace
          </Link>
        </div>
        <Dashboard
          stats={dashboard.stats}
          projects={dashboard.projects}
          members={dashboard.members}
          attention={attention}
          activities={activities}
          workspaceBase={workspaceBase}
        />
      </div>
    </MainLayout>
  );
}
