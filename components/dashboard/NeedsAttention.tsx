// components/dashboard/NeedsAttention.tsx
import Link from 'next/link';
import { AlertTriangle, CalendarClock } from 'lucide-react';

export interface AttentionItem {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  href: string | null;
  projectName: string | null;
  assigneeName: string | null;
  isMe: boolean;
  isOverdue: boolean;
}

interface NeedsAttentionProps {
  items: AttentionItem[];
  overdueCount: number;
  dueSoonCount: number;
  workspaceBase: string | null;
}

function dueLabel(item: AttentionItem): { text: string; tone: 'overdue' | 'soon' | 'today' } {
  if (!item.dueDate) return { text: 'No due date', tone: 'soon' };
  const due = new Date(item.dueDate);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const dayDiff = Math.round((startOfDue.getTime() - startOfToday.getTime()) / 86400000);

  if (dayDiff < 0) {
    const days = -dayDiff;
    return { text: days === 1 ? '1d overdue' : `${days}d overdue`, tone: 'overdue' };
  }
  if (dayDiff === 0) return { text: 'Due today', tone: 'today' };
  if (dayDiff === 1) return { text: 'Due tomorrow', tone: 'today' };
  return {
    text: `Due ${due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
    tone: 'soon',
  };
}

const toneStyles = {
  overdue: 'text-red-600 dark:text-red-400',
  today: 'text-amber-600 dark:text-amber-400',
  soon: 'text-muted-foreground',
};

export function NeedsAttention({ items, overdueCount, dueSoonCount, workspaceBase }: NeedsAttentionProps) {
  const hasAny = items.length > 0;

  return (
    <div className="animate-enter rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6" style={{ '--i': 3 } as React.CSSProperties}>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-semibold tracking-tight text-foreground">Needs Attention</h3>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {overdueCount > 0 && `${overdueCount} OVERDUE`}
            {overdueCount > 0 && dueSoonCount > 0 && ' · '}
            {dueSoonCount > 0 && `${dueSoonCount} DUE SOON`}
            {overdueCount === 0 && dueSoonCount === 0 && 'ON TRACK'}
          </p>
        </div>
        {workspaceBase && (
          <Link
            href={`${workspaceBase}/tasks`}
            className="rounded-md px-2 py-1 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
          >
            View all
          </Link>
        )}
      </div>

      {!hasAny ? (
        <div className="flex flex-col items-center py-8 text-center">
          <CalendarClock className="mb-3 h-8 w-8 text-muted-foreground/50" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            Nothing urgent — no overdue or upcoming deadlines.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => {
            const due = dueLabel(item);
            const row = (
              <>
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    item.isOverdue ? 'bg-red-500' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {item.title}
                    </span>
                    {item.isMe && (
                      <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary">
                        YOU
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {item.projectName && <span className="truncate">{item.projectName}</span>}
                    {item.projectName && <span aria-hidden="true">·</span>}
                    <span className={toneStyles[due.tone]}>{due.text}</span>
                    {item.assigneeName && !item.isMe && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.assigneeName}</span>
                      </>
                    )}
                  </span>
                </span>
                {item.isOverdue && (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                )}
              </>
            );

            return (
              <li key={item.id}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className="flex items-start gap-3 rounded-lg px-1 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-start gap-3 px-1 py-2.5">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
