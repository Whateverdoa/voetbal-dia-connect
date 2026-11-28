"use client";

import { useEffect, useState } from "react";

export function useClockNow(anchor: number | undefined) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (anchor == null) return;

    const syncClock = () => setNow(Date.now());
    const syncVisibleClock = () => {
      if (document.visibilityState === "visible") syncClock();
    };

    const initialTimer = window.setTimeout(syncClock, 0);
    const interval = window.setInterval(syncClock, 1000);
    document.addEventListener("visibilitychange", syncVisibleClock);
    window.addEventListener("focus", syncClock);
    window.addEventListener("pageshow", syncClock);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncVisibleClock);
      window.removeEventListener("focus", syncClock);
      window.removeEventListener("pageshow", syncClock);
    };
  }, [anchor]);

  return now;
}
