// components/dashboard/Dashboard.tsx
"use client";

import { MetricCards } from './MetricCards';
import { ActivityStream, type ActivityEntry } from './ActivityStream';
import { NeedsAttention, type AttentionItem } from './NeedsAttention';
import { CompletionSnapshot } from './CompletionSnapshot';
import { QuickActionSidebar } from './QuickActionSidebar';

interface DashboardStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
}

interface DashboardProps {
  stats: DashboardStats;
  projects?: number;
  members?: number;
  attention?: AttentionItem[];
  activities?: ActivityEntry[];
  workspaceBase?: string | null;
}

export default function Dashboard({
  stats,
  projects = 0,
  members = 0,
  attention = [],
  activities = [],
  workspaceBase = null,
}: DashboardProps) {
  const overdueCount = attention.filter((a) => a.isOverdue).length;
  const dueSoonCount = attention.length - overdueCount;

  return (
    <div className="space-y-6">
      {/* KPI cards — all values from verified DB counts */}
      <MetricCards
        projectsCount={projects}
        tasksCount={stats.pending}
        overdueCount={stats.overdue}
        membersCount={members}
        workspaceBase={workspaceBase}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main column: actionable first, then the editorial feed */}
        <div className="space-y-6 lg:col-span-2">
          <NeedsAttention
            items={attention}
            overdueCount={overdueCount}
            dueSoonCount={dueSoonCount}
            workspaceBase={workspaceBase}
          />
          <ActivityStream activities={activities} />
        </div>

        {/* Sidebar column: completion pulse + shortcuts */}
        <div className="space-y-6 lg:col-span-1">
          <CompletionSnapshot
            total={stats.total}
            completed={stats.completed}
            overdue={stats.overdue}
          />
          <QuickActionSidebar workspaceBase={workspaceBase} />
        </div>
      </div>
    </div>
  );
}
