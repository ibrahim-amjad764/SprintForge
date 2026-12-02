import { connectDB } from '@/lib/db';
import { notFound } from 'next/navigation';
import Team from '@/models/Team';
import { filterTasks } from '@/services/task.service';
import LazyCalendarClient from '@/components/calendar/LazyCalendarClient';
import { requireWorkspaceAccess } from '@/lib/page-guards';
import logger from '@/lib/logger';

export const revalidate = 0;

export default async function TeamCalendarPage({
  params,
}: {
  params: Promise<{ workspaceId: string; teamId: string }>;
}) {
  await connectDB();

  const { workspaceId, teamId } = await params;
  await requireWorkspaceAccess(workspaceId);

  // The team must belong to this workspace — anything else is a 404,
  // never a cross-workspace data leak.
  const team = await Team.findOne({ _id: teamId, workspace: workspaceId })
    .select('name')
    .lean();
  if (!team) {
    notFound();
  }

  const workspaceTasks = await filterTasks({ workspace: workspaceId });
  // teamId may arrive as ObjectId, string, or populated Team object —
  // normalize all shapes before comparing.
  const teamTasks = workspaceTasks.filter((t) => {
    const raw = t.teamId as unknown;
    if (!raw) return false;
    if (typeof raw === 'string') return raw === teamId;
    const obj = raw as { _id?: unknown; id?: unknown };
    return String(obj._id ?? obj.id ?? '') === teamId;
  });

  logger.info(
    { values: [teamId, teamTasks.length] },
    'Team calendar tasks loaded:',
  );

  return (
    <div>
      <div className="mb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
          Team
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          {team.name} — Calendar
        </h1>
      </div>
      <LazyCalendarClient initialTasks={JSON.parse(JSON.stringify(teamTasks))} />
    </div>
  );
}
