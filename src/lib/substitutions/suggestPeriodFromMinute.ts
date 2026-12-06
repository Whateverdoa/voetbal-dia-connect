/**
 * Map a match minute to a period for substitution planning.
 * Boundary minutes belong to the later period.
 */
export function suggestPeriodFromMinute(
  minute: number,
  quarterCount: number,
  regulationDurationMinutes = 60
): number {
  if (!Number.isFinite(minute) || minute < 0) return 1;
  if (quarterCount <= 1) return 1;
  if (!Number.isFinite(regulationDurationMinutes) || regulationDurationMinutes <= 0) {
    return 1;
  }
  const perPeriod = regulationDurationMinutes / quarterCount;
  if (perPeriod <= 0) return 1;
  const period = Math.floor(minute / perPeriod) + 1;
  return Math.min(quarterCount, Math.max(1, period));
}
