import { makeFunctionReference } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";

export type RefereeAvailabilityStatus = "available" | "unavailable";
export type RefereeAvailabilityChoice = RefereeAvailabilityStatus | "unset";
type AvailabilityDates = { dates: string[] };

export const refereeAvailabilityApi = {
  getOwn: makeFunctionReference<"query", AvailabilityDates,
    { date: string; status: RefereeAvailabilityStatus }[] | null>("refereeAvailability:getOwn"),
  setOwn: makeFunctionReference<"mutation", { date: string; status: RefereeAvailabilityChoice },
    { status: RefereeAvailabilityChoice }>("refereeAvailability:setOwn"),
  adminDays: makeFunctionReference<"query", AvailabilityDates,
    { date: string; available: number; unavailable: number }[] | null>("refereeAvailability:adminDays"),
  adminMatch: makeFunctionReference<"query", { matchId: Id<"matches"> },
    { date: string; entries: { refereeId: Id<"referees">; status: RefereeAvailabilityStatus }[] } | null>("refereeAvailability:adminMatch"),
  adminCandidateDay: makeFunctionReference<"query", { date: string; refereeId: Id<"referees"> },
    { date: string; refereeId: Id<"referees">; status: RefereeAvailabilityChoice } | null>("refereeAvailability:adminCandidateDay"),
};
