// components/dashboard/CompletionSnapshot.tsx

interface CompletionSnapshotProps {
  total: number;
  completed: number;
  overdue: number;
}

export function CompletionSnapshot({ total, completed, overdue }: CompletionSnapshotProps) {
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  const R = 26;
  const CIRC = 2 * Math.PI * R;
  const offset = CIRC * (1 - pct / 100);

  return (
    <div className="animate-enter rounded-2xl border border-border bg-card p-5 shadow-card" style={{ '--i': 5 } as React.CSSProperties}>
      <h3 className="font-semibold tracking-tight text-foreground">Completion</h3>
      <div className="mt-4 flex items-center gap-5">
        <div className="relative h-16 w-16 shrink-0">
          <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
            <circle cx="32" cy="32" r={R} fill="none" strokeWidth="6" className="stroke-muted" />
            <circle
              cx="32"
              cy="32"
              r={R}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={offset}
              className="stroke-emerald-500 transition-[stroke-dashoffset] duration-700"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold tabular-nums">
            {pct}%
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-sm text-foreground">
            <span className="font-medium">{completed}</span>
            <span className="text-muted-foreground"> of {total} tasks done</span>
          </p>
          <p className={`mt-1 text-xs ${overdue > 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
            {overdue > 0 ? `${overdue} overdue` : 'No overdue tasks'}
          </p>
        </div>
      </div>
    </div>
  );
}
