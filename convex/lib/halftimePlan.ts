import { resolveRegulationMinutes } from "./matchTiming";

type Period = {
  currentQuarter: number;
  quarterCount: number;
  regulationDurationMinutes?: number;
};

export function isSecondHalfStart(match: Period): boolean {
  return match.currentQuarter === match.quarterCount / 2 + 1;
}

/** A missing minute with an explicit period means kickoff of that period in the coach planner. */
export function isHalftimePlanRow(
  match: Period,
  row: { status: string; targetMinute?: number; targetQuarter?: number },
): boolean {
  if (row.status !== "pending" || !isSecondHalfStart(match)) return false;
  return row.targetMinute === undefined
    ? row.targetQuarter === match.currentQuarter
    : row.targetMinute === resolveRegulationMinutes(match) / 2;
}
