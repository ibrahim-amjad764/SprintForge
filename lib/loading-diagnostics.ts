// lib/loading-diagnostics.ts
//
// Development-only timing instrumentation for the cinematic intro.
// Every event is timestamped relative to navigationStart
// (performance.now() origin) and printed in a consistent format:
//   [00.450s] Event name
// A final summary prints when the page becomes visible.
//
// Never logs tokens, cookies, session IDs or user data — event names
// and timestamps only. Entire module is a no-op in production.

'use client';

const ENABLED = process.env.NODE_ENV === 'development';

interface DiagEvent {
  t: number; // ms since navigationStart
  label: string;
}

const events: DiagEvent[] = [];
let summaryPrinted = false;

function fmt(t: number): string {
  return `[${(t / 1000).toFixed(3).padStart(6, '0')}s]`;
}

/* Log a named loading-stage event. No-op outside development. */
export function diag(label: string): void {
  if (!ENABLED || typeof performance === 'undefined') return;
  const t = performance.now();
  events.push({ t, label });
   
  console.log(`${fmt(t)} ${label}`);
}

/*
Print the grouped summary once — call when the page is visible.
Includes the requested breakdown: total nav-to-visible, cinematic
duration, app init duration, wait-for-load, fade duration, and any
stage that exceeded expectations.
*/
export function diagSummary(): void {
  if (!ENABLED || summaryPrinted) return;
  summaryPrinted = true;

  const find = (label: string) => events.find((e) => e.label === label)?.t;
  const nav = 0;
  const introStart = find('Cinematic intro mounted') ?? find('Cinematic animation started');
  const minReached = find('Minimum 4000ms reached');
  const loadFired = find('Window load event');
  const fadeStart = find('Fade-out started');
  const removed = find('Overlay removed');
  const visible = find('Page visible');

  const total = visible != null ? visible - nav : null;
  const cinematic =
    introStart != null && removed != null ? removed - introStart : null;
  const init = loadFired != null ? loadFired - nav : null;
  const waitedForLoad =
    minReached != null && loadFired != null ? loadFired - minReached : null;
  const fade = fadeStart != null && removed != null ? removed - fadeStart : null;

   
  console.group('[SPRINTFORGE LOADING DIAGNOSTICS — SUMMARY]');
   
  console.log('Events:', events.map((e) => `${fmt(e.t)} ${e.label}`).join('\n       '));
   
  console.table({
    'nav → page visible (ms)': total?.toFixed(0),
    'cinematic duration (ms)': cinematic?.toFixed(0),
    'app init / window.load (ms)': init?.toFixed(0),
    'wait for load after 4s min (ms)': waitedForLoad?.toFixed(0),
    'fade-out duration (ms)': fade?.toFixed(0),
  });

  const anomalies: string[] = [];
  if (waitedForLoad != null && waitedForLoad > 1500) {
    anomalies.push(`window.load took ${waitedForLoad.toFixed(0)}ms after the 4s minimum — slow assets/network`);
  }
  if (init != null && minReached != null && init < minReached) {
    anomalies.push('app ready BEFORE 4s minimum — intro held by design');
  }
  if (init != null && minReached != null && init > minReached + 500) {
    anomalies.push(`app ready ${((init - (minReached ?? 0)) / 1000).toFixed(2)}s AFTER min duration — intro waited on load`);
  }
  if (anomalies.length) {
     
    console.warn('Unexpected delays:', anomalies);
  } else {
     
    console.log('No unexpected delays detected.');
  }
   
  console.groupEnd();
}
