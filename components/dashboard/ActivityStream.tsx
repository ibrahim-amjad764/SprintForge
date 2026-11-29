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
  actorAvatar?: string | null;
  context?: string | null;
  createdAt: string; // ISO 8601
}

interface ActivityStreamProps {
  activities: ActivityEntry[];
}

// Category → rail dot color. Subtle, desaturated, brand-consistent.
const categoryDot: Record<string, string> = {
  task: 'bg-emerald-500',
  project: 'bg-blue-500',
  workspace: 'bg-violet-500',
  member: 'bg-sky-500',
  comment: 'bg-amber-500',
  integration: 'bg-primary',
};

const fallbackIcon: LucideIcon = CheckCircle;

const categoryIcon: Record<string, LucideIcon> = {
  task: ListTodo,
  project: FolderKanban,
  workspace: Building2,
  member: UserPlus,
  comment: MessageSquare,
  integration: Plug,
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

function Avatar({ entry }: { entry: ActivityEntry }) {
  const size = 'h-7 w-7 text-[10px]';
  if (entry.actorAvatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are arbitrary/user-provided
      <img
        src={entry.actorAvatar}
        alt=""
        className={`${size} shrink-0 rounded-full object-cover ring-1 ring-border`}
      />
    );
  }
  if (entry.actorName) {
    return (
      <span
        className={`${size} flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary ring-1 ring-primary/20`}
        aria-hidden="true"
      >
        {initials(entry.actorName)}
      </span>
    );
  }
  // No actor identity (e.g. system event) — category glyph instead.
  const Icon = categoryIcon[entry.category] ?? fallbackIcon;
  return (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground ring-1 ring-border`}
      aria-hidden="true"
    >
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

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
  const nonEmpty = GROUP_ORDER.filter((b) => buckets[b].length > 0);

  return (
    <div className="animate-enter rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6" style={{ '--i': 3 } as React.CSSProperties}>
      <div className="mb-4">
        <h3 className="font-semibold tracking-tight text-foreground">Recent Activity</h3>
      </div>

      {!hasAny ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Activity will appear here as your team works.
        </p>
      ) : (
        <div>
          {nonEmpty.map((bucket, gi) => {
            const items = buckets[bucket];
            return (
              <div key={bucket}>
                <div
                  className={`px-1 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground/70 ${
                    gi === 0 ? 'pt-1' : 'pt-5'
                  }`}
                >
                  {GROUP_LABELS[bucket]}
                </div>
                <div>
                  {items.map(({ entry, date }, i) => {
                    const dot = categoryDot[entry.category] ?? 'bg-muted-foreground/50';
                    const isLast = i === items.length - 1;

                    return (
                      <div
                        key={entry.id}
                        className="flex items-start gap-3 px-1 py-2"
                      >
                        {/* Rail: category-colored dot on a hairline */}
                        <div className="relative flex w-4 shrink-0 justify-center self-stretch" aria-hidden="true">
                          {!isLast && (
                            <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-border/70" />
                          )}
                          {isLast && items.length > 1 && (
                            <span className="absolute left-1/2 top-0 h-[23px] w-px -translate-x-1/2 bg-border/70" />
                          )}
                          <span
                            className={`relative mt-[19px] h-2 w-2 shrink-0 rounded-full ring-4 ring-card ${dot}`}
                          />
                        </div>

                        <Avatar entry={entry} />

                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug">
                            {entry.actorName && (
                              <span className="font-medium text-foreground">{entry.actorName} </span>
                            )}
                            <span className="text-foreground/80">{entry.message}</span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            {entry.context && (
                              <span className="truncate">{entry.context}</span>
                            )}
                            {entry.context && <span aria-hidden="true">·</span>}
                            <span className="shrink-0" title={formatAbsolute(date)}>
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
