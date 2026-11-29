// components/dashboard/ActivityStream.tsx
"use client";

import {
  CheckCircle,
  Plug,
  FolderKanban,
  Building2,
  UserPlus,
  MessageSquare,
  ListTodo,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type ActivityCategory =
  | 'task'
  | 'project'
  | 'workspace'
  | 'member'
  | 'comment'
  | 'integration';

// Normalized feed entry — mapped from the API/service layer so this
// component never sees raw Mongoose documents.
export interface ActivityEntry {
  id: string;
  category: ActivityCategory | string;
  message: string;
  actorName?: string | null;
  resourceName?: string | null;
  createdAt: string; // ISO 8601
}

interface ActivityStreamProps {
  activities: ActivityEntry[];
}

const categoryMeta: Record<string, { icon: LucideIcon; color: string; label: string }> = {
  task: {
    icon: ListTodo,
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
    label: 'Task',
  },
  project: {
    icon: FolderKanban,
    color: 'text-primary bg-primary/10 border-primary/25',
    label: 'Project',
  },
  workspace: {
    icon: Building2,
    color: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/25',
    label: 'Workspace',
  },
  member: {
    icon: UserPlus,
    color: 'text-primary bg-primary/10 border-primary/25',
    label: 'Member',
  },
  comment: {
    icon: MessageSquare,
    color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
    label: 'Comment',
  },
  integration: {
    icon: Plug,
    color: 'text-primary bg-primary/10 border-primary/25',
    label: 'Integration',
  },
};

const fallbackMeta = {
  icon: CheckCircle,
  color: 'text-muted-foreground bg-muted border-border',
  label: 'Activity',
};

function dayBucket(date: Date): 'today' | 'yesterday' | 'earlier' {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000);
  if (date >= startOfToday) return 'today';
  if (date >= startOfYesterday) return 'yesterday';
  return 'earlier';
}

const GROUP_LABELS = { today: 'Today', yesterday: 'Yesterday', earlier: 'Earlier' } as const;
const GROUP_ORDER = ['today', 'yesterday', 'earlier'] as const;

function formatRowTime(date: Date, bucket: keyof typeof GROUP_LABELS): string {
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (bucket !== 'earlier') return time;
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${time}`;
}

function formatAbsolute(date: Date): string {
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

type Bucket = keyof typeof GROUP_LABELS;

export function ActivityStream({ activities }: ActivityStreamProps) {
  const buckets: Record<Bucket, { entry: ActivityEntry; date: Date }[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };

  const sorted = [...activities]
    .map((entry) => ({ entry, date: new Date(entry.createdAt) }))
    .filter((x) => !Number.isNaN(x.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  for (const item of sorted) {
    buckets[dayBucket(item.date)].push(item);
  }

  const hasAny = sorted.length > 0;

  return (
    <div className="animate-enter rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6" style={{ '--i': 3 } as React.CSSProperties}>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-semibold tracking-tight text-foreground">Recent Activity</h3>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">LIVE FEED</p>
        </div>
        <button className="rounded-md px-2 py-1 text-sm font-medium text-primary transition-colors hover:bg-primary/10">
          View all
        </button>
      </div>

      {!hasAny ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No recent activity yet.
        </p>
      ) : (
        <div>
          {GROUP_ORDER.map((bucket, gi) => {
            const items = buckets[bucket];
            if (items.length === 0) return null;
            return (
              <div key={bucket}>
                <div
                  className={`px-1 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground/80 ${
                    gi === 0 || buckets[GROUP_ORDER[gi - 1]].length === 0 ? 'pt-1' : 'pt-4'
                  }`}
                >
                  {GROUP_LABELS[bucket]}
                </div>
                <div className="space-y-0.5">
                  {items.map(({ entry, date }, i) => {
                    const meta = categoryMeta[entry.category] ?? fallbackMeta;
                    const Icon = meta.icon;

                    return (
                      <div
                        key={entry.id}
                        className="animate-enter flex items-start gap-3 rounded-lg px-1 py-2 transition-colors hover:bg-muted/50"
                        style={{ '--i': 4 + gi * 6 + i } as React.CSSProperties}
                      >
                        <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${meta.color}`}>
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug text-foreground">
                            {entry.actorName && (
                              <span className="font-medium text-foreground">{entry.actorName} </span>
                            )}
                            <span className="text-foreground/80">{entry.message}</span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{meta.label}</span>
                            {entry.resourceName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{entry.resourceName}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span title={formatAbsolute(date)}>
                              {formatRowTime(date, bucket)}
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
