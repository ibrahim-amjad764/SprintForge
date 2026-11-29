// components/dashboard/Dashboard.tsx
"use client";

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { MetricCards } from './MetricCards';
import { ActivityStream, type ActivityEntry } from './ActivityStream';
import { QuickActionSidebar } from './QuickActionSidebar';
import { EmptyState } from './EmptyState';
import { useLocalStorageSubscription } from '@/hooks/useLocalStorageSubscription';

interface DashboardStats {
  total?: number;
  projects?: number;
  members?: number;
}

export default function Dashboard({ stats, workspaceId, activities = [] }: { stats: DashboardStats; workspaceId?: string; activities?: ActivityEntry[] }) {
  const [showEmptyState, setShowEmptyState] = useState<'projects' | 'tasks' | 'members' | null>(null);
  const pathname = usePathname();

  // Subscribe to calendarTasks changes for real-time metrics updates
  const calendarTasks = useLocalStorageSubscription({ key: 'calendarTasks' });

  // Recalculate task count when tasks change
  const taskCount =
    calendarTasks && workspaceId
      ? calendarTasks.filter((task: { projectId?: unknown }) => {
          // Filter by workspace context
          const pathParts = pathname?.split('/') || [];
          const currentProjectId = pathParts[4] || undefined;

          if (currentProjectId) {
            return String(task.projectId) === String(currentProjectId);
          }
          return true; // All tasks in workspace
        }).length
      : undefined;

  const displayStats =
    taskCount !== undefined ? { ...stats, total: taskCount } : stats;

  const handleCreateProject = () => {
    setShowEmptyState('projects');
  };

  const handleAssignTask = () => {
    setShowEmptyState('tasks');
  };

  const handleInviteMember = () => {
    setShowEmptyState('members');
  };

  // If showing empty state, render that instead
  if (showEmptyState) {
    return (
      <div className="space-y-6">
        <button
          onClick={() => setShowEmptyState(null)}
          className="text-sm text-blue-600 dark:text-blue-300 hover:text-blue-800 dark:text-blue-300"
        >
          ← Back to Dashboard
        </button>
        <EmptyState
          type={showEmptyState}
          onAction={() => setShowEmptyState(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Metric Cards */}
      <MetricCards
        projectsCount={displayStats?.projects || stats?.projects || 0}
        tasksCount={displayStats?.total || stats?.total || 0}
        membersCount={displayStats?.members || stats?.members || 1}
        onCreateProject={handleCreateProject}
        onCreateTask={handleAssignTask}
        onInviteMember={handleInviteMember}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Content Area */}
        <div className="lg:col-span-2 space-y-6">
          {/* Activity Stream */}
          <ActivityStream activities={activities} />
        </div>

        {/* Sidebar */}
        <div className="lg:col-span-1">
          <QuickActionSidebar
            onCreateProject={handleCreateProject}
            onAssignTask={handleAssignTask}
            onInviteMember={handleInviteMember}
          />
        </div>
      </div>
    </div>
  );
}
