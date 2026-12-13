import { makeFunctionReference } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import type { MatchStatus } from "@/components/match/types";

type DutyRole = "coach" | "referee" | "reporter";
type MatchDutyArgs = { matchId: Id<"matches"> };
type VersionedDutyArgs = MatchDutyArgs & { expectedVersion: number };
type MatchDutyView = {
  managed: boolean;
  holder: DutyRole | null;
  isHolder: boolean;
  version: number;
  status: MatchStatus;
  cancelledAt?: number;
  canClaimCoach: boolean;
  canClaimReferee: boolean;
  canRelease: boolean;
  canAssignReporter: boolean;
  publicCode?: string;
  reporterEmail?: string;
};

// The web release uses the independently deployed Reporter endpoints.
export const matchDutyApi = {
  get: makeFunctionReference<"query", MatchDutyArgs, MatchDutyView | null>("matchDuty:get"),
  claim: makeFunctionReference<"mutation", VersionedDutyArgs & { role: DutyRole }, number>("matchDuty:claim"),
  release: makeFunctionReference<"mutation", VersionedDutyArgs, number>("matchDuty:release"),
  assignReporter: makeFunctionReference<"mutation", MatchDutyArgs & { email: string | null }, null>(
    "matchDuty:assignReporter",
  ),
};
