import { internalMutation, mutation } from "./_generated/server";
import { v } from "convex/values";
import { verifyClockPin } from "./pinHelpers";
import { fetchRefereeForMatch } from "./refereeHelpers";
import { resumeHalftime } from "./lib/resumeHalftime";

export const configureBreakClock = mutation({
  args: {
    matchId: v.id("matches"),
    useBreakClock: v.boolean(),
    breakClockAutoStart: v.boolean(),
  },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (!match) throw new Error("Wedstrijd niet gevonden");
    const referee = await fetchRefereeForMatch(ctx, match);
    if (!(await verifyClockPin(ctx, match, undefined, referee))) {
      throw new Error("Geen toegang tot deze wedstrijd");
    }
    if (match.status === "live" || match.status === "finished") {
      throw new Error("Rustklok kan niet tijdens of na de wedstrijd aangepast worden");
    }

    await ctx.db.patch(args.matchId, {
      useBreakClock: args.useBreakClock,
      breakClockAutoStart: args.breakClockAutoStart,
    });
  },
});

export const autoResumeFromBreak = internalMutation({
  args: {
    matchId: v.id("matches"),
    expectedBreakEndAt: v.number(),
  },
  handler: async (ctx, args) => {
    const match = await ctx.db.get(args.matchId);
    if (!match) return;
    if (match.status !== "halftime") return;
    if (match.scheduledBreakEndAt !== args.expectedBreakEndAt) return;
    if (match.useBreakClock === false || match.breakClockAutoStart === false) return;

    await resumeHalftime(ctx, match, "AUTO_RESUME_FROM_BREAK");
  },
});
