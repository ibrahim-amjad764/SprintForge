import CinematicLoader from '@/components/ui/cinematic-loader';

/*
Route-level loading for the root segment — initial application
entry. The cinematic sequence plays WHILE the app initializes in
parallel; it never blocks readiness and is swapped out the instant
content is ready (the page's own .page-enter animation carries the
reveal). Per-route loading.tsx files keep their skeletons for
subsequent in-app navigation.
*/
export default function Loading() {
  return <CinematicLoader />;
}
