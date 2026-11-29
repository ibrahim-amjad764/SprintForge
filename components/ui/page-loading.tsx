// components/ui/page-loading.tsx
'use client';

import { Skeleton, SkeletonList } from '@/components/ui/Skeleton';

/*
Route-level content skeleton — header bar + card list matching the
standard page layout. Used by per-route loading.tsx files so navigation
shows content-shaped placeholders instead of blank screens.
*/
export default function PageLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" role="status" aria-label="Loading page">
      <div className="mb-8 flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>
      <SkeletonList count={rows} />
    </div>
  );
}
