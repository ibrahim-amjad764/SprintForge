"use client";

import Link from "next/link";
import { FolderKanban, CheckSquare, Users, AlertTriangle, Plus } from "lucide-react";

interface MetricCardProps {
  title: string;
  count: number;
  icon: React.ElementType;
  accent: 'primary' | 'success' | 'danger' | 'accent';
  href?: string;
  actionLabel?: string;
  index?: number;
}

const accentStyles = {
  primary: 'border-primary/20 bg-primary/10 text-primary',
  success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  danger: 'border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400',
  accent: 'border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-400',
};

function MetricCard({ title, count, icon: Icon, accent, href, actionLabel, index = 0 }: MetricCardProps) {
  return (
    <div
      className="animate-enter flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-popover"
      style={{ '--i': index } as React.CSSProperties}
    >
      <div className="flex items-start justify-between">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${accentStyles[accent]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        {href && actionLabel && (
          <Link
            href={href}
            aria-label={actionLabel}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <p className="mt-4 font-mono text-3xl font-semibold tracking-tight tabular-nums">
        {count}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{title}</p>
    </div>
  );
}

interface MetricCardsProps {
  projectsCount?: number;
  tasksCount?: number;
  overdueCount?: number;
  membersCount?: number;
  workspaceBase?: string | null;
}

export function MetricCards({
  projectsCount = 0,
  tasksCount = 0,
  overdueCount = 0,
  membersCount = 0,
  workspaceBase = null,
}: MetricCardsProps) {
  const base = workspaceBase ?? undefined;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
      <MetricCard
        title="Active Projects"
        count={projectsCount}
        icon={FolderKanban}
        accent="primary"
        href={base ? `${base}/projects` : undefined}
        actionLabel="Create Project"
        index={0}
      />
      <MetricCard
        title="Open Tasks"
        count={tasksCount}
        icon={CheckSquare}
        accent="success"
        href={base ? `${base}/tasks` : undefined}
        actionLabel="Assign Task"
        index={1}
      />
      <MetricCard
        title="Overdue"
        count={overdueCount}
        icon={AlertTriangle}
        accent={overdueCount > 0 ? 'danger' : 'accent'}
        href={base ? `${base}/tasks` : undefined}
        actionLabel="Review Overdue"
        index={2}
      />
      <MetricCard
        title="Team Members"
        count={membersCount}
        icon={Users}
        accent="accent"
        href={base ? `${base}/settings` : undefined}
        actionLabel="Manage Members"
        index={3}
      />
    </div>
  );
}
