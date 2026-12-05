import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { applyBenchSubstitutionWithSlotTransfer } from "./benchSubstitutionCore";

async function applyPlannedPositionSwap(
  ctx: MutationCtx,
  matchId: Id<"matches">,
  playerAId: Id<"players">,
  playerBId: Id<"players">
) {
  const mpA = await ctx.db
    .query("matchPlayers")
    .withIndex("by_match_player", (q) =>
      q.eq("matchId", matchId).eq("playerId", playerAId)
    )
    .first();
  const mpB = await ctx.db
    .query("matchPlayers")
    .withIndex("by_match_player", (q) =>
      q.eq("matchId", matchId).eq("playerId", playerBId)
    )
    .first();

  if (!mpA || !mpB) {
    throw new Error("Speler zit niet in deze wedstrijd");
  }
  if (mpA._id === mpB._id || !mpA.onField || !mpB.onField) {
    throw new Error("Beide spelers moeten echt op het veld staan");
  }

  const slotA = mpA.fieldSlotIndex;
  const slotB = mpB.fieldSlotIndex;
  await ctx.db.patch(mpA._id, { fieldSlotIndex: slotB });
  await ctx.db.patch(mpB._id, { fieldSlotIndex: slotA });
}

/** The caller authorizes the operation and selects a pending row in this transaction. */
export async function executePlannedRow(
  ctx: MutationCtx,
  plan: Doc<"substitutionPlans">,
  event: { commandType: string; correlationId?: string; stagedEventId?: Id<"matchEvents"> },
) {
  if ((plan.kind ?? "substitution") === "positionSwap") {
    await applyPlannedPositionSwap(
      ctx,
      plan.matchId,
      plan.playerOutId,
      plan.playerInId
    );
  } else {
    await applyBenchSubstitutionWithSlotTransfer(ctx, {
      matchId: plan.matchId,
      playerOutId: plan.playerOutId,
      playerInId: plan.playerInId,
      ...event,
      reconcilePlan: false,
    });
  }

  const now = Date.now();
  await ctx.db.patch(plan._id, {
    status: "executed",
    executedAt: now,
    updatedAt: now,
  });
}
