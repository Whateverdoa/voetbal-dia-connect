import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { executePlannedRow } from "./executePlannedRow";
import { isHalftimePlanRow, isSecondHalfStart } from "./halftimePlan";
import { buildEventGameTimeStamp } from "./matchEventGameTime";
import { deriveOpenStagedSubstitutions } from "./matchEventProjection";
import { isUnavailable } from "./matchPlayerAvailability";

type FieldSlots = Map<Id<"players">, number | undefined>;

function canApplyRow(
  row: Doc<"substitutionPlans">,
  roster: Map<Id<"players">, Doc<"matchPlayers">>,
  field: FieldSlots,
): boolean {
  const outgoing = roster.get(row.playerOutId);
  const incoming = roster.get(row.playerInId);
  if (!outgoing || !incoming || outgoing.playerId === incoming.playerId) return false;
  if (!field.has(outgoing.playerId) || isUnavailable(incoming)) return false;

  const outgoingSlot = field.get(outgoing.playerId);
  const incomingSlot = field.get(incoming.playerId);
  // Plan rows cannot designate a new goalkeeper. The coach handles keeper changes.
  if (outgoing.isKeeper || incoming.isKeeper || outgoingSlot === 0 || incomingSlot === 0) return false;
  if (row.kind !== "positionSwap") return !field.has(incoming.playerId);
  return !isUnavailable(outgoing) &&
    outgoingSlot !== undefined && incomingSlot !== undefined && outgoingSlot !== incomingSlot;
}

/** Run in the same transaction as the restart, while event times are still at the period boundary. */
async function applyHalftimePlan(
  ctx: MutationCtx,
  match: Doc<"matches">,
  players: Doc<"matchPlayers">[],
  field: FieldSlots,
) {
  const rows = await ctx.db.query("substitutionPlans")
    .withIndex("by_match_sequence", (q) => q.eq("matchId", match._id))
    .collect();
  const planned = rows.filter((row) => isHalftimePlanRow(match, row));
  if (planned.length === 0) return;
  const roster = new Map(players.map((player) => [player.playerId, player]));
  const openStaged = deriveOpenStagedSubstitutions(await ctx.db.query("matchEvents")
    .withIndex("by_match", (q) => q.eq("matchId", match._id))
    .collect());
  let executed = 0;
  for (const row of planned) {
    // Re-evaluate the field after each action. Conflicts stay pending for the coach.
    if (!canApplyRow(row, roster, field)) continue;
    const { playerOutId, playerInId } = row;
    const positionSwap = row.kind === "positionSwap";
    const outgoingSlot = field.get(playerOutId);
    const incomingSlot = field.get(playerInId);
    const stagedIndex = positionSwap ? -1 : openStaged.findIndex(
      (staged) => staged.outId === playerOutId && staged.inId === playerInId,
    );
    const staged = stagedIndex >= 0 ? openStaged.splice(stagedIndex, 1)[0] : undefined;
    await executePlannedRow(ctx, row, {
      commandType: "AUTO_HALFTIME_SUBSTITUTION",
      correlationId: String(row._id),
      stagedEventId: staged?.stagedEventId,
    });
    field.set(playerInId, outgoingSlot);
    if (positionSwap) field.set(playerOutId, incomingSlot);
    else field.delete(playerOutId);
    executed++;
  }

  if (executed > 0) {
    for (const domain of ["lineup", "plan"] as const) {
      await ctx.db.insert("matchPlanAudit", {
        matchId: match._id,
        domain,
        actorSubject: "system:halftime-plan",
        actorName: "DIA Live",
        action: "Rustwissels uitgevoerd bij de hervatting",
        created: false,
        existingBefore: true,
        createdAt: Date.now(),
      });
    }
  }
}

export async function resumeHalftime(
  ctx: MutationCtx,
  match: Doc<"matches">,
  commandType: "RESUME_FROM_HALFTIME" | "AUTO_RESUME_FROM_BREAK",
) {
  if (match.status !== "halftime") return;
  const now = Date.now();
  const players = await ctx.db.query("matchPlayers")
    .withIndex("by_match", (q) => q.eq("matchId", match._id))
    .collect();
  const field = new Map(
    players.filter((player) => player.onField).map((player) => [player.playerId, player.fieldSlotIndex]),
  );
  if (isSecondHalfStart(match)) await applyHalftimePlan(ctx, match, players, field);

  await ctx.db.patch(match._id, {
    status: "live",
    quarterStartedAt: now,
    pausedAt: undefined,
    accumulatedPauseTime: 0,
    frozenClockMs: undefined,
    activeStoppageStartedAt: undefined,
    halftimeStartedAt: undefined,
    scheduledBreakEndAt: undefined,
  });

  for (const player of players) {
    if (field.has(player.playerId)) {
      await ctx.db.patch(player._id, { lastSubbedInAt: now });
    } else if (player.lastSubbedInAt !== undefined) {
      // Old clients could start this interval during the break.
      await ctx.db.patch(player._id, { lastSubbedInAt: undefined });
    }
  }

  const stamp = buildEventGameTimeStamp({ ...match, quarterStartedAt: now }, now);
  await ctx.db.insert("matchEvents", {
    matchId: match._id,
    type: "quarter_start",
    quarter: match.currentQuarter,
    matchMs: stamp.gameSecond * 1000,
    commandType,
    timestamp: now,
    ...stamp,
    createdAt: now,
  });
}
