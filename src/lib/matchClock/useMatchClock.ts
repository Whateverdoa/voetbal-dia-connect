"use client";

import { computeElapsedMs, formatElapsed } from "./engine";
import type { MatchClockSnapshot } from "./types";
import { useClockNow } from "./useClockNow";

export function useMatchClock(snapshot: MatchClockSnapshot) {
  const anchor = snapshot.status === "live" ? snapshot.quarterStartedAt : undefined;
  const now = useClockNow(anchor);
  const elapsedMs = computeElapsedMs(snapshot, now);

  return {
    elapsedMs,
    display: elapsedMs == null ? "--:--" : formatElapsed(elapsedMs),
    isRunning: anchor != null,
    hasClock: elapsedMs != null,
  };
}
