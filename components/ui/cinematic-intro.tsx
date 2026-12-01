// components/ui/cinematic-intro.tsx
'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import CinematicLoader from '@/components/ui/cinematic-loader';
import { diag, diagSummary } from '@/lib/loading-diagnostics';

/*
One-time cinematic brand entrance, mounted in the root layout.

Timing contract:
- The FULL choreography must complete before exit begins. Completion
  is signaled by the tagline's animationend (~5.2s into the scene),
  not by an arbitrary timer.
- Exit ALSO requires app readiness (window 'load' / readyState
  complete / 6s cap) — whichever finishes LAST wins.
- Absolute safety cap (8.5s) forces the fade regardless, so the
  overlay can never stick.
- Layout persists across client-side navigations → no replay.
- prefers-reduced-motion → renders nothing.
*/

const FADE_MS = 650;
// Never wait on window.load forever — app treated as ready anyway.
const MAX_WAIT_MS = 12000;
// Absolute ceiling: even if sequence-complete never fires (e.g. a
// missed animationend), the overlay cannot stay up past this.
// Must exceed the tagline choreography end (~12.2s with 11.3s delay).
const SAFETY_MS = 15000;

function subscribeMotion(callback: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}
const getReduced = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const getServerReduced = () => false;

type Phase = 'play' | 'fade' | 'done';

// Stable bridge between the loader's animationend callback (render
// scope) and the effect-scoped finish logic (closure scope). Using a
// ref avoids stale-closure bugs and keeps timers out of render.
const seqApiRef: {
  current: { onSequenceComplete: () => void } | null;
} = { current: null };

export default function CinematicIntro() {
  const reduced = useSyncExternalStore(subscribeMotion, getReduced, getServerReduced);
  const [phase, setPhase] = useState<Phase>('play');
  const mountedLoggedRef = useRef(false);

  // Diagnostics: overlay lifecycle completion events.
  useEffect(() => {
    if (phase !== 'done') return;
    diag('Overlay removed');
    const raf = requestAnimationFrame(() => {
      diag('Page visible');
      diagSummary();
    });
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  useEffect(() => {
    if (reduced) return;
    // NOTE: no early-return guard here — React StrictMode runs
    // effect → cleanup → effect. Each run must (re)arm its own
    // timers/listeners; the previous run's cleanup already cleared
    // them. A ref-based skip would leave the intro stuck forever.
    if (!mountedLoggedRef.current) {
      mountedLoggedRef.current = true;
      diag('CinematicIntro mounted');
      diag('Cinematic animation started');
    }

    let finished = false;
    let ready = document.readyState === 'complete';
    let seqDone = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    const onLoadEvent = () => onReady('load event');

    const beginFade = (reason: string) => {
      if (finished) return;
      finished = true;
      diag(`Fade-out started (${reason})`);
      setPhase('fade');
      doneTimer = setTimeout(() => setPhase('done'), FADE_MS);
    };


    // Exit requires BOTH: full sequence played AND app ready.
    const maybeFinish = () => {
      if (finished || !ready || !seqDone) return;
      beginFade('sequence complete + app ready');
    };

    const onSequenceComplete = () => {
      if (seqDone) return;
      seqDone = true;
      diag('Cinematic sequence complete');
      maybeFinish();
    };

    const onReady = (source: string) => {
      diag(`Window load event (${source})`);
      diag('Application readiness detected');
      ready = true;
      maybeFinish();
    };

    // Hard cap on load-wait, and absolute ceiling on total intro.
    const capTimer = setTimeout(() => {
      if (!ready) onReady('timeout cap');
    }, MAX_WAIT_MS);
    const safetyTimer = setTimeout(() => {
      beginFade('safety timeout');
    }, SAFETY_MS);

    if (ready) {
      maybeFinish();
    } else {
      window.addEventListener('load', onLoadEvent, { once: true });
      // readyState can lag the load event — poll as a safety net.
      poll = setInterval(() => {
        if (document.readyState === 'complete') {
          if (poll) clearInterval(poll);
          onReady('readyState poll');
        }
      }, 250);
    }

    // Expose sequence-complete to the loader's animationend callback.
    seqApiRef.current = { onSequenceComplete };

    return () => {
      window.removeEventListener('load', onLoadEvent);
      if (poll) clearInterval(poll);
      if (capTimer) clearTimeout(capTimer);
      if (safetyTimer) clearTimeout(safetyTimer);
      if (doneTimer) clearTimeout(doneTimer);
      seqApiRef.current = null;
    };
  }, [reduced]);

  if (reduced || phase === 'done') return null;

  return (
    <div
      className={`cine-intro${phase === 'fade' ? ' cine-intro--fade' : ''}`}
      aria-hidden="true"
    >
      <CinematicLoader
        onSequenceComplete={() => seqApiRef.current?.onSequenceComplete()}
      />
    </div>
  );
}
