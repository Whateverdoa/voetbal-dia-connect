import { makeFunctionReference } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";

type MatchArgs = { matchId: Id<"matches"> };
type ReviewedChange = MatchArgs & { revision: string; requestId: string };
export type RefereeReviewDecision = "assign" | "search";
export type RefereeReviewMatch = MatchArgs & {
  teamName: string;
  opponent: string;
  isHome: boolean;
  scheduledAt: number;
};
export type RefereeReviewItem = RefereeReviewMatch & {
  status: "pending" | "searching";
  revision: string;
  candidate?: { refereeId: Id<"referees">; name: string };
};
export type RefereeReviewMode = { enabled: boolean; canEnable: boolean; canDisable: boolean; revision: string };
type OwnReviewStatus = "open" | "pending" | "declined" | "waiting";
type ReviewResult = { deduped: boolean };

export const refereeReviewApi = {
  getAdminQueue: makeFunctionReference<"query", Record<string, never>,
    RefereeReviewItem[] | null>("refereeMatchReviews:getAdminQueue"),
  getAdminMode: makeFunctionReference<"query", MatchArgs,
    RefereeReviewMode | null>("refereeMatchReviews:getAdminMode"),
  setMode: makeFunctionReference<"mutation", ReviewedChange & { enabled: boolean },
    ReviewResult>("refereeMatchReviews:setMode"),
  decide: makeFunctionReference<"mutation", ReviewedChange & { decision: RefereeReviewDecision },
    ReviewResult>("refereeMatchReviews:decide"),
  getOwn: makeFunctionReference<"query", { matchIds: Id<"matches">[] },
    (MatchArgs & { status: OwnReviewStatus })[] | null>("refereeMatchReviews:getOwn"),
  getOwnPending: makeFunctionReference<"query", Record<string, never>,
    RefereeReviewMatch[] | null>("refereeMatchReviews:getOwnPending"),
  submit: makeFunctionReference<"mutation", MatchArgs,
    { status: "pending" }>("refereeMatchReviews:submit"),
};
