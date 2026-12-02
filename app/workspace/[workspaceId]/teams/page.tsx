import TeamsClient from '@/components/team/TeamsClient';
import { requireWorkspaceAccess } from '@/lib/page-guards';
import { connectDB } from '@/lib/db';
import { getProjects } from '@/services/project.service';
import logger from '@/lib/logger';

export default async function TeamsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  logger.info("=== TEAMS PAGE INITIALIZED ===");

  await connectDB();
  const { workspaceId } = await params;
  await requireWorkspaceAccess(workspaceId);
  logger.info({ values: [workspaceId] }, "Teams page workspaceId:");

  // Quick-task creation needs a real project — tasks are always
  // project-scoped, so we fetch the workspace's projects up front.
  const projects = (await getProjects(workspaceId)).map((p) => ({
    id: String(p._id),
    name: p.name,
  }));

  return (
    <div>
      <div className="mb-6">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
          Workspace
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Teams</h1>
      </div>
      <TeamsClient
        workspaceId={workspaceId}
        projects={JSON.parse(JSON.stringify(projects))}
      />
    </div>
  );
}
