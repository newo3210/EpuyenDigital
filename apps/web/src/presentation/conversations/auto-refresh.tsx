'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Refresh interval - 15 s polling instead of Realtime (design non-goal).
export const AUTO_REFRESH_MS = 15_000;

// Auto-refresh - re-renders the server components every interval while the tab is visible.
export function AutoRefresh({ intervalMs = AUTO_REFRESH_MS }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [router, intervalMs]);

  return null;
}
