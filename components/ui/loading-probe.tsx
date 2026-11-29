// components/ui/loading-probe.tsx
'use client';

import { useEffect } from 'react';
import { diag } from '@/lib/loading-diagnostics';

/*
Dev-only loading diagnostics probe — mounted once in the root
layout. Logs navigation/document/layout mount timings. Renders
nothing; production bundle gets a no-op via the dev gate.
*/
export default function LoadingProbe() {
  useEffect(() => {
    diag('Browser navigation started');
    diag('Root layout mounted');

    const onDcl = () => diag('DOMContentLoaded');
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', onDcl, { once: true });
    } else {
      diag('DOMContentLoaded');
    }

    return () => document.removeEventListener('DOMContentLoaded', onDcl);
  }, []);

  return null;
}
