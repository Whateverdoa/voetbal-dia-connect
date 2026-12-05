/**
 * Shared bench substitution: transfer fieldSlotIndex + sub_in/sub_out events.
 */
import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { recordPlayingTime } from "../playingTimeHelpers";
import {
  buildEventGameTimeStamp,
  getEffectiveEventTime,
} from "./matchEventGameTime";
import { throwIfUnavailable } from "./matchPlayerAvailability";
import { markMatchingPendingPlanExecuted } from "./markMatchingPendingPlanExecuted";

export async function applyBenchSubstitutionWithSlotTransfer(
  ctx: MutationCtx,
  args: {
    matchId: Id<"matches">;
    playerOutId: Id<"players">;
    playerInId: Id<"players">;
    correlationId?: string;
    stagedEventId?: Id<"matchEvents">;
    commandType: string;
    /** When false, caller already reconciled the plan row (e.g. executePlanItem). */
    reconcilePlan?: boolean;
  }
): Promise<void> {
  const match = await ctx.db.get(args.matchId);
  if (!match) {
    throw new Error("Wedstrijd niet gevonden");
  }
  if (match.status === "finished") {
    throw new Error("Wissels zijn gesloten — wedstrijd is afgelopen");
  }
  if (match.status !== "live" && match.status !== "halftime") {
    throw new Error("Wisselen kan alleen tijdens de wedstrijd");
  }

  const now = Date.now();
  const effectiveEventTime = getEffectiveEventTime(match, now);
  const substitutionStamp = buildEventGameTimeStamp(match, effectiveEventTime);

  const mpOut = await ctx.db
    .query("matchPlayers")
    .withIndex("by_match_player", (q) =>
      q.eq("matchId", args.matchId).eq("playerId", args.playerOutId)
    )
    .first();

  const mpIn = await ctx.db
    .query("matchPlayers")
    .withIndex("by_match_player", (q) =>
      q.eq("matchId", args.matchId).eq("playerId", args.playerInId)
    )
    .first();

  if (!mpOut || !mpIn) {
    throw new Error("Speler niet in deze wedstrijd");
  }
  if (!mpOut.onField) {
    throw new Error("Speler die eruit gaat moet op het veld staan");
  }
  if (mpIn.onField) {
    throw new Error("Speler die erin gaat moet op de bank staan");
  }
  throwIfUnavailable(mpIn, "sub");

  const slotToTransfer = mpOut.fieldSlotIndex;

  if (match.status === "live" && mpOut.lastSubbedInAt) {
    await recordPlayingTime(ctx, mpOut, now);
  }
  await ctx.db.patch(mpOut._id, {
    onField: false,
    lastSubbedInAt: undefined,
    fieldSlotIndex: undefined,
  });

  const mpInUpdates: {
    onField: boolean;
    lastSubbedInAt?: number;
    fieldSlotIndex?: number;
  } = {
    onField: true,
    lastSubbedInAt: match.status === "live" ? now : undefined,
  };
  if (slotToTransfer !== undefined && slotToTransfer !== null) {
    mpInUpdates.fieldSlotIndex = slotToTransfer;
  }
  await ctx.db.patch(mpIn._id, mpInUpdates);

  const eventTime = {
    matchId: args.matchId,
    quarter: match.currentQuarter,
    matchMs: substitutionStamp.gameSecond * 1000,
    correlationId: args.correlationId,
    commandType: args.commandType,
    stagedEventId: args.stagedEventId,
    timestamp: effectiveEventTime,
    ...substitutionStamp,
    createdAt: now,
  };
  if (args.stagedEventId) {
    await ctx.db.insert("matchEvents", {
      ...eventTime,
      type: "substitution_executed",
      playerId: args.playerOutId,
      relatedPlayerId: args.playerInId,
    });
  }
  await ctx.db.insert("matchEvents", {
    ...eventTime,
    type: "sub_out",
    playerId: args.playerOutId,
    relatedPlayerId: args.playerInId,
  });
  await ctx.db.insert("matchEvents", {
    ...eventTime,
    type: "sub_in",
    playerId: args.playerInId,
    relatedPlayerId: args.playerOutId,
  });

  if (args.reconcilePlan !== false) {
    await markMatchingPendingPlanExecuted(ctx, {
      matchId: args.matchId,
      playerOutId: args.playerOutId,
      playerInId: args.playerInId,
      kind: "substitution",
      match,
    });
  }
}
