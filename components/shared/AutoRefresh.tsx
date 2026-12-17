'use client';
// Pakka Sauda: re-renders server data every few seconds (our "realtime"). Owner: Workstream A. Real from Phase 0.
// Drop <AutoRefresh /> into any page whose data another person changes (offers, saudas, admin).
// To keep the phone and the server light it skips a tick while the previous refresh is still running, pauses while
// the tab is hidden or the screen is off, and refreshes once as soon as the farmer comes back.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';

export function AutoRefresh({ seconds = 3 }: { seconds?: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const pendingRef = useRef(false);
  pendingRef.current = pending;

  useEffect(() => {
    const tick = () => {
      if (document.hidden || pendingRef.current) return;
      startTransition(() => router.refresh());
    };
    const t = setInterval(tick, seconds * 1000);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router, seconds]);
  return null;
}
