// components/ui/app-toaster.tsx
'use client';

import { useSyncExternalStore } from 'react';
import { Toaster } from 'react-hot-toast';

function subscribe(callback: () => void) {
  const mq = window.matchMedia('(max-width: 639px)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getSnapshot() {
  return window.matchMedia('(max-width: 639px)').matches;
}

function getServerSnapshot() {
  return false; // SSR/first paint: desktop position
}

/*
App-wide toast host. Position is responsive:
  - desktop (>=640px): top-right, clear of the fixed navbar
  - mobile (<640px):  top-center, respects env(safe-area-inset-top)

z-index sits above page content/dialogs (dialogs use z-50) but below
toasts intentionally — notifications must remain visible. Toasts are
non-interactive-blocking: pointer events pass around them via the
library's own container styling.
*/
export default function AppToaster() {
  const isMobile = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <Toaster
      position={isMobile ? 'top-center' : 'top-right'}
      gutter={12}
      containerStyle={{
        top: isMobile
          ? 'calc(env(safe-area-inset-top, 0px) + 12px)'
          : '76px', // below the fixed navbar
        zIndex: 90,
      }}
      toastOptions={{
        style: {
          background: 'var(--popover)',
          color: 'var(--popover-foreground)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          boxShadow: 'var(--shadow-popover)',
          padding: '12px 14px',
          fontSize: '14px',
          maxWidth: 'min(92vw, 380px)',
        },
        // Slide-in from the positioned edge; reduced-motion is handled
        // globally in globals.css (all animations collapse).
        className:
          '!animate-[sf-toast-in_.25s_cubic-bezier(.22,1,.36,1)]',
        ariaProps: { role: 'status', 'aria-live': 'polite' },
      }}
    />
  );
}
