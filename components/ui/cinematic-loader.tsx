// components/ui/cinematic-loader.tsx
'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { diag } from '@/lib/loading-diagnostics';

/*
Cinematic brand entrance — shown by app/loading.tsx while the
application initializes IN PARALLEL. This component never blocks or
delays readiness: Next.js swaps it for real content the moment the
route is ready, and the page's own .page-enter animation carries the
reveal. All motion is CSS/SVG except a lightweight particle canvas.

- prefers-reduced-motion → static emblem + wordmark, no canvas.
- Mobile (<640px) → fewer particles, simplified ring detail.
- Canvas pauses when the tab is hidden and cleans up on unmount.
- Status text cycles honest initialization messages — never a fake %.
*/

const STATUSES = [
  'INITIALIZING SYSTEM',
  'ESTABLISHING SECURE SESSION',
  'LOADING WORKSPACE',
  'PREPARING YOUR EXPERIENCE',
  'READY',
];

const LETTERS = 'SPRINTFORGE'.split('');

function subscribeMotion(callback: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}
const getReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const getServerReduced = () => false;

function subscribeMobile(callback: () => void) {
  const mq = window.matchMedia('(max-width: 639px)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}
const getMobile = () => window.matchMedia('(max-width: 639px)').matches;
const getServerMobile = () => false;

/* Angular SF monogram — stroke-drawn letterforms, blueprint style. */
function Emblem({ detailed }: { detailed: boolean }) {
  return (
    <svg
      viewBox="0 0 160 160"
      className="cine-emblem"
      role="img"
      aria-label="SprintForge emblem"
      onAnimationEnd={(e) => {
        // Child SVG animations (energy, rings, nodes, draws) bubble
        // animationend up to the <svg> — only the emblem's own
        // entrance animation counts.
        if (e.animationName === 'sf-cine-emblem-in') diag('SF emblem revealed');
      }}
    >
      <defs>
        <radialGradient id="cine-energy" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#258BFF" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#258BFF" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#258BFF" stopOpacity="0" />
        </radialGradient>
        <filter id="cine-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Ambient energy core */}
      <circle className="cine-energy" cx="80" cy="80" r="62" fill="url(#cine-energy)" />

      {/* Precision rings — drawn via dashoffset */}
      <circle
        className="cine-ring cine-ring-outer"
        cx="80" cy="80" r="72"
        fill="none" stroke="rgba(120,180,255,0.5)" strokeWidth="1"
        strokeDasharray="4 7"
      />
      <circle
        className="cine-ring cine-ring-inner"
        cx="80" cy="80" r="58"
        fill="none" stroke="rgba(120,180,255,0.35)" strokeWidth="1"
        strokeDasharray="2 10"
      />
      {detailed && (
        <circle
          className="cine-ring cine-ring-ticks"
          cx="80" cy="80" r="66"
          fill="none" stroke="rgba(120,180,255,0.22)" strokeWidth="1"
          strokeDasharray="1 12.6"
        />
      )}
      {/* Cardinal nodes */}
      {[
        [80, 8], [80, 152], [8, 80], [152, 80],
      ].map(([x, y], i) => (
        <circle key={i} className="cine-node" cx={x} cy={y} r="1.6"
          fill="#7DB8FF" />
      ))}

      {/* SF monogram — angular stroke letterforms */}
      <g className="cine-mono" filter="url(#cine-glow)" fill="none"
        stroke="#BFE0FF" strokeWidth="7" strokeLinecap="square"
        strokeLinejoin="miter">
        {/* S — stacked angular chevrons */}
        <path className="cine-draw cine-draw-1" d="M98 46 L76 62 L98 78 L76 94" />
        {/* F — vertical stem + two arms */}
        <path className="cine-draw cine-draw-2" d="M116 46 V114 M116 46 H136 M116 80 H130" />
      </g>
    </svg>
  );
}

function Particles({ mobile }: { mobile: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const count = mobile ? 14 : 42;
    let w = 0, h = 0, raf = 0;
    let pts: { x: number; y: number; r: number; s: number; o: number }[] = [];

    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.4,
        s: 0.08 + Math.random() * 0.25,   // slow drift px/frame
        o: 0.08 + Math.random() * 0.3,
      }));
    };

    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.y -= p.s;
        if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(125,184,255,${p.o})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else raf = requestAnimationFrame(tick);
    };

    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mobile]);

  return <canvas ref={ref} className="cine-particles" aria-hidden="true" />;
}

export default function CinematicLoader({
  onSequenceComplete,
}: {
  onSequenceComplete?: () => void;
} = {}) {
  const reduced = useSyncExternalStore(subscribeMotion, getReduced, getServerReduced);
  const mobile = useSyncExternalStore(subscribeMobile, getMobile, getServerMobile);
  const [statusIdx, setStatusIdx] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const t = setInterval(
      () => setStatusIdx((i) => (i + 1) % STATUSES.length),
      1800,
    );
    return () => clearInterval(t);
  }, [reduced]);

  return (
    <div
      className="cine-root"
      role="status"
      aria-live="polite"
      aria-label="Loading SprintForge"
    >
      {!reduced && <Particles mobile={mobile} />}

      <div className="cine-stage">
        <Emblem detailed={!mobile} />

        {/* Cinematic wordmark — per-letter staggered reveal */}
        <h1 className="cine-wordmark" aria-label="SprintForge">
          {LETTERS.map((ch, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="cine-letter"
              style={{ animationDelay: `${2.6 + i * 0.07}s` }}
              onAnimationEnd={
                i === LETTERS.length - 1 ? () => diag('Typography revealed') : undefined
              }
            >
              {ch}
            </span>
          ))}
        </h1>
        <p
          className="cine-tagline"
          aria-hidden="true"
          onAnimationEnd={(e) => {
            // Tagline is the final one-shot choreography element —
            // its animationend marks sequence completion. The
            // progress bar and particles are ambient and continue.
            if (e.animationName === 'sf-cine-fade') onSequenceComplete?.();
          }}
        >
          ENGINEERING MOMENTUM
        </p>

        {/* Indeterminate progress — honest: no fabricated percentage */}
        {!reduced && (
          <div className="cine-progress" aria-hidden="true">
            <div className="cine-progress-track">
              <div className="cine-progress-bar" />
            </div>
            <p className="cine-status" key={statusIdx}>
              {STATUSES[statusIdx]}
            </p>
          </div>
        )}
      </div>

      <span className="sr-only">Loading SprintForge…</span>
    </div>
  );
}
