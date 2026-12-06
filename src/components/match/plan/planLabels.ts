import { firstNameOf, formatFieldLabel } from "@/lib/cards/formatCardName";
import { formatMatchPeriod } from "@/lib/matchPeriodLabels";
import { planKindLabel } from "@/lib/substitutions/presentPlanAdapters";
import type {
  MatchPlayer,
  SubstitutionPlanKind,
  SubstitutionPlanRow,
} from "@/components/match/types";

export function names(players: MatchPlayer[]): string {
  return players.length === 0
    ? "geen"
    : players
        .map((player) => formatFieldLabel(player.name, player.number))
        .filter(Boolean)
        .join(", ");
}

/** Timing for plan rows with an optional match minute. */
export function timingLabel(
  row: SubstitutionPlanRow,
  quarterCount: number
): string {
  const chip =
    row.targetQuarter != null
      ? formatMatchPeriod(row.targetQuarter, quarterCount)
      : null;
  if (chip != null && row.targetMinute != null) {
    return `${chip} · ~${row.targetMinute}`;
  }
  if (chip != null) {
    return chip;
  }
  if (row.targetMinute != null) {
    return `~${row.targetMinute}'`;
  }
  return "—";
}

export function rowKind(row: SubstitutionPlanRow): SubstitutionPlanKind {
  return row.kind ?? "substitution";
}

/** Bank → veld with role labels (e.g. "b: Krijn 12 → v: Sem 7"). */
export function rowLabel(row: SubstitutionPlanRow): string {
  const fromBank =
    formatFieldLabel(row.inName ?? "", row.inNumber) ||
    firstNameOf(row.inName ?? "") ||
    "?";
  const fromField =
    formatFieldLabel(row.outName ?? "", row.outNumber) ||
    firstNameOf(row.outName ?? "") ||
    "?";
  return rowKind(row) === "positionSwap"
    ? `${fromField} ↔ ${fromBank}`
    : `b: ${fromBank} → v: ${fromField}`;
}

export function rowBadge(row: SubstitutionPlanRow): string {
  return planKindLabel(rowKind(row));
}

/** Same colour language as the TV sidebar: amber leaves the pitch, sky stays on it. */
export function rowBadgeClass(row: SubstitutionPlanRow): string {
  return rowKind(row) === "positionSwap"
    ? "bg-sky-100 text-sky-800"
    : "bg-amber-100 text-amber-800";
}
