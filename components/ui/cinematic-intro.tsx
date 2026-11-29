// components/ui/cinematic-intro.tsx
'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import CinematicLoader from '@/components/ui/cinematic-loader';
import { diag, diagSummary } from '@/lib/loading-diagnostics';

/*
One-time cinematic brand entrance, mounted in the root layout.

Timing contract:
- Plays for a MINIMUM of ~4s from mount (fresh document load).
- ALSO waits until the window 'load' event (app resources ready).
- Fades out only when BOTH conditions hold — never delays readiness,
  never cuts the intro early, never waits on fabricated progress.
- Layout persists across client-side navigations, so the intro
  cannot replay on internal nav; a browser refresh remounts it.
- prefers-reduced-motion → renders nothing (page loads normally).
*/

const MIN_DURATION_MS = 4000;
const FADE_MS = 650;

function subscribeMotion(callback: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}
const getReduced = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const getServerReduced = () => false;

type Phase = 'play' | 'fade' | 'done';

export default function CinematicIntro() {
  const reduced = useSyncExternalStore(subscribeMotion, getReduced, getServerReduced);
  const [phase, setPhase] = useState<Phase>('play');
  const bootedRef = useRef(false);

  useEffect(() => {
    if (reduced || bootedRef.current) return;
    bootedRef.current = true;
    diag('CinematicIntro mounted');
    diag('Cinematic animation started');

    const startedAt = performance.now();
    let finished = false;
    let ready = document.readyState === 'complete';
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    const beginFade = () => {
      if (finished) return;
      finished = true;
      diag('Fade-out started');
      setPhase('fade');
      doneTimer = setTimeout(() => setPhase('done'), FADE_MS);
    };

    const maybeFinish = () => {
      if (finished || !ready) return;
      const remaining = MIN_DURATION_MS - (performance.now() - startedAt);
      if (remaining <= 0) {
        diag('Minimum 4000ms reached');
        beginFade();
      } else {
        fadeTimer = setTimeout(() => {
          diag('Minimum 4000ms reached');
          beginFade();
        }, remaining);
      }
    };

    const onReady = () => {
      diag('Window load event');
      diag('Application readiness detected');
      ready = true;
      maybeFinish();
    };

    if (ready) {
      maybeFinish();
    } else {
      window.addEventListener('load', onReady, { once: true });
      // readyState can lag the load event — poll as a safety net.
      poll = setInterval(() => {
        if (document.readyState === 'complete') {
          if (poll) clearInterval(poll);
          onReady();
        }
      }, 250);
    }

    return () => {
      window.removeEventListener('load', onReady);
      if (poll) clearInterval(poll);
      if (fadeTimer) clearTimeout(fadeTimer);
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, [reduced]);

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

  if (reduced || phase === 'done') return null;

  return (
    <div
      className={`cine-intro${phase === 'fade' ? ' cine-intro--fade' : ''}`}
      aria-hidden="true"
    >
      <CinematicLoader />
    </div>
  );
}
