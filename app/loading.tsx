import { Zap } from 'lucide-react';

/*
Branded route-level loading state — matches the auth shell brand mark
(Zap tile + wordmark) with a restrained pulse. Server component: no
client JS, renders instantly while the segment loads.
*/
export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading SprintForge"
      className="flex h-screen flex-col items-center justify-center gap-5 bg-background"
    >
      <div className="flex items-center gap-2.5 animate-fade">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-glow">
          <Zap className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-bold tracking-tight">SprintForge</span>
      </div>
      <div className="h-1 w-32 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full w-1/2 animate-[sf-shimmer_1.4s_ease-in-out_infinite] rounded-full bg-primary/70" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
