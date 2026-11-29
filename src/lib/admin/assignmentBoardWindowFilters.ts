import { getPlayWeekStartMs } from "@/lib/referee/playWeek";
import type { AssignmentBoardMatchLike } from "./assignmentBoard";

export type AssignmentBoardRefereeNeedFilter =
  | "alle"
  | "scheids-nodig"
  | "coach-fluit-onder10";

export type AssignmentBoardDateWindowFilter =
  | "huidige-speelweek"
  | "drie-weekenden"
  | "alles";

const dayMs = 24 * 60 * 60 * 1000;
const liveStatuses = new Set(["live", "halftime", "lineup"]);

function extractTeamAge(teamName: string) {
  const upper = teamName.toUpperCase();
  const match = upper.match(/\b(?:J|M)?O(\d{1,2})\b/);
  if (!match) return null;
  const age = Number.parseInt(match[1], 10);
  return Number.isNaN(age) ? null : age;
}

function isUnderTenTeam(teamName: string) {
  const age = extractTeamAge(teamName);
  return age !== null && age <= 10;
}

export function filterAssignmentBoardRefereeNeeds<T extends AssignmentBoardMatchLike>(
  matches: T[],
  filter: AssignmentBoardRefereeNeedFilter
) {
  if (filter === "alle") return matches;

  return matches.filter((match) => {
    const underTenSelfRef = isUnderTenTeam(match.teamName) && match.status === "scheduled";
    if (filter === "coach-fluit-onder10") return underTenSelfRef;
    return !underTenSelfRef;
  });
}

function getStartOfDay(timestampMs: number) {
  const date = new Date(timestampMs);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function getAssignmentWeekBounds(at: number) {
  const weekStart = getPlayWeekStartMs(at);
  // Tuesday of the following week is safely past Monday midnight across a DST change.
  const weekEnd = getPlayWeekStartMs(weekStart + 8 * dayMs);
  return { weekStart, weekEnd };
}

export function filterAssignmentBoardDateWindow<T extends AssignmentBoardMatchLike>(
  matches: T[],
  windowFilter: AssignmentBoardDateWindowFilter,
  { at = Date.now(), includeOngoing = true }: { at?: number; includeOngoing?: boolean } = {},
) {
  if (windowFilter === "alles") return matches;

  const { weekStart, weekEnd } = getAssignmentWeekBounds(at);
  const threeWeekendsEnd = getStartOfDay(at) + 21 * dayMs;

  return matches.filter((match) => {
    if (includeOngoing && liveStatuses.has(match.status)) return true;
    if (!match.scheduledAt) return false;
    if (windowFilter === "huidige-speelweek") {
      return match.scheduledAt >= weekStart && match.scheduledAt < weekEnd;
    }
    return match.scheduledAt >= weekStart && match.scheduledAt < threeWeekendsEnd;
  });
}
