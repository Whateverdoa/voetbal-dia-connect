import {
  signalQuarterExtraMinute,
  signalQuarterNominalEnd,
} from "./clockSignals";
import { formatMatchPeriod } from "@/lib/matchPeriodLabels";
import { getQuarterBaseMs } from "./engine";
import type { MatchClockSnapshot } from "./types";

export type QuarterReminderKind = "nominal" | "extra_1" | "extra_2";

export function getQuarterDurationMs(
  snapshot: Pick<MatchClockSnapshot, "quarterCount" | "regulationDurationMinutes">
): number {
  const regulationMinutes = snapshot.regulationDurationMinutes ?? 60;
  return (regulationMinutes * 60 * 1000) / Math.max(1, snapshot.quarterCount);
}

export function getNominalQuarterEndMs(
  snapshot: Pick<
    MatchClockSnapshot,
    "currentQuarter" | "quarterCount" | "regulationDurationMinutes"
  >
): number {
  return getQuarterBaseMs(snapshot) + getQuarterDurationMs(snapshot);
}

export function getExtraMinutesPastNominal(
  elapsedMs: number,
  nominalEndMs: number
): number {
  if (elapsedMs < nominalEndMs) return 0;
  return Math.floor((elapsedMs - nominalEndMs) / 60_000);
}

export function quarterReminderKey(
  quarter: number,
  kind: QuarterReminderKind
): string {
  return `${quarter}:${kind}`;
}

export function buildQuarterReminderMessage(
  kind: QuarterReminderKind,
  currentQuarter: number,
  quarterCount: number
): string {
  const periodTitle = formatMatchPeriod(currentQuarter, quarterCount);
  const periodLabel = periodTitle.toLowerCase();
  const isFinalSegment = currentQuarter >= quarterCount;
  const endSubject = isFinalSegment ? "het wedstrijdeinde" : `einde ${periodLabel}`;

  switch (kind) {
    case "nominal":
      return isFinalSegment
        ? `${periodTitle} is af — beëindig de wedstrijd`
        : `${periodTitle} is af — tik op Einde ${periodLabel}`;
    case "extra_1":
      return `1 minuut extra — bevestig ${endSubject}`;
    case "extra_2":
      return `2 minuten extra — bevestig ${endSubject}`;
  }
}

/** Returns the next reminder that should fire, at most one per evaluation. */
export function detectNextQuarterReminder(
  elapsedMs: number | null,
  snapshot: MatchClockSnapshot,
  fired: ReadonlySet<string>
): QuarterReminderKind | null {
  if (
    snapshot.status !== "live" ||
    snapshot.quarterStartedAt == null ||
    elapsedMs == null
  ) {
    return null;
  }

  const quarter = snapshot.currentQuarter;
  const nominalEndMs = getNominalQuarterEndMs(snapshot);

  if (
    elapsedMs >= nominalEndMs &&
    !fired.has(quarterReminderKey(quarter, "nominal"))
  ) {
    return "nominal";
  }

  const extraMinutes = getExtraMinutesPastNominal(elapsedMs, nominalEndMs);

  if (
    extraMinutes >= 2 &&
    !fired.has(quarterReminderKey(quarter, "extra_2"))
  ) {
    return "extra_2";
  }

  if (
    extraMinutes >= 1 &&
    !fired.has(quarterReminderKey(quarter, "extra_1"))
  ) {
    return "extra_1";
  }

  return null;
}

export function fireQuarterReminderSignal(kind: QuarterReminderKind): void {
  if (kind === "nominal") {
    signalQuarterNominalEnd();
    return;
  }
  signalQuarterExtraMinute();
}
