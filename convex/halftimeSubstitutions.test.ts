// @vitest-environment node
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = {
  "./matchPhase3Actions.ts": () => import("./matchPhase3Actions"),
  "./matchLineupCore.ts": () => import("./matchLineupCore"),
  "./matchLifecycleActions.ts": () => import("./matchLifecycleActions"),
  "./breakClockActions.ts": () => import("./breakClockActions"),
  "./substitutionPlans.ts": () => import("./substitutionPlans"),
  "./_generated/server.ts": () => import("./_generated/server"),
};
const minute = 60_000;
const kickoff = Date.UTC(2026, 11, 5, 9);
const coachEmail = "lead@example.test";

async function liveMatch(quarterCount = 2, regulationDurationMinutes = 60) {
  const t = convexTest(schema, modules);
  const { matchId, starters, bench } = await t.run(async (ctx) => {
    const clubId = await ctx.db.insert("clubs", { name: "DIA", slug: "dia", createdAt: kickoff });
    const teamId = await ctx.db.insert("teams", { clubId, name: "Test", slug: "test", createdAt: kickoff });
    const coachId = await ctx.db.insert("coaches", { name: "Coach", email: coachEmail, teamIds: [teamId], createdAt: kickoff });
    const matchId = await ctx.db.insert("matches", {
      teamId, coachId, leadCoachId: coachId, publicCode: "BREAK1", opponent: "Uit", isHome: true,
      status: "live", currentQuarter: 1, quarterCount, regulationDurationMinutes,
      homeScore: 0, awayScore: 0, showLineup: false, startedAt: kickoff,
      quarterStartedAt: kickoff, breakClockAutoStart: false, createdAt: kickoff,
    });
    const starters: Id<"players">[] = [];
    const bench: Id<"players">[] = [];
    for (const [index, name] of ["A", "B", "C", "D", "E"].entries()) {
      const playerId = await ctx.db.insert("players", { teamId, name, active: true, createdAt: kickoff });
      const onField = index < 2;
      if (onField) starters.push(playerId);
      else bench.push(playerId);
      await ctx.db.insert("matchPlayers", {
        matchId, playerId, onField, isKeeper: false, createdAt: kickoff,
        ...(onField ? { fieldSlotIndex: index + 1, lastSubbedInAt: kickoff } : {}),
      });
    }
    return { matchId, starters, bench };
  });
  const coach = t.withIdentity({ subject: "lead", email: coachEmail });
  const add = (playerOutId: Id<"players">, playerInId: Id<"players">, targetMinute?: number, kind?: Doc<"substitutionPlans">["kind"]) =>
    coach.mutation(api.substitutionPlans.addPlanItem, { matchId, playerOutId, playerInId, targetMinute, kind });
  const endPeriod = () => coach.mutation(api.matchLifecycleActions.nextQuarter, { matchId });
  const resume = () => coach.mutation(api.matchLifecycleActions.resumeFromHalftime, { matchId });
  const state = async () => {
    const data = await t.run(async (ctx) => ({
      match: await ctx.db.get(matchId),
      players: await ctx.db.query("matchPlayers").withIndex("by_match", q => q.eq("matchId", matchId)).collect(),
      plans: await ctx.db.query("substitutionPlans").withIndex("by_match_sequence", q => q.eq("matchId", matchId)).collect(),
      events: await ctx.db.query("matchEvents").withIndex("by_match", q => q.eq("matchId", matchId)).collect(),
    }));
    return {
      ...data,
      players: new Map(data.players.map(p => [p.playerId, p])),
      plans: new Map(data.plans.map(p => [p._id, p.status])),
    };
  };
  return { t, coach, matchId, starters, bench, add, endPeriod, resume, state };
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(kickoff); });
afterEach(() => { vi.useRealTimers(); });

describe("planned halftime substitutions at the restart", () => {
  it("keeps the original lineup in the break and applies the edited bank and position swaps in plan order", async () => {
    const f = await liveMatch();
    const [a, b] = f.starters;
    const [c, d, e] = f.bench;
    const change = await f.add(a, c, 30);
    const withdrawn = await f.add(b, e, 30);
    const later = await f.add(b, c, 48);
    const untimed = await f.add(b, c);
    vi.setSystemTime(kickoff + 30.5 * minute);
    await f.endPeriod();
    const atBreak = await f.state();
    expect(atBreak.match?.status).toBe("halftime");
    expect(atBreak.players.get(a)).toMatchObject({ onField: true, minutesPlayed: 30.5 });
    expect(atBreak.players.get(c)?.onField).toBe(false);
    expect(atBreak.plans.get(change)).toBe("pending");
    expect(atBreak.events.map(e => e.type)).toEqual(["quarter_end"]);

    await f.coach.mutation(api.substitutionPlans.updatePlanItem, { planId: change, playerInId: d });
    await f.coach.mutation(api.substitutionPlans.skipPlanItem, { planId: withdrawn });
    const positions = await f.add(b, d, 30, "positionSwap");
    const restart = kickoff + 43 * minute;
    vi.setSystemTime(restart);
    await expect(f.t.mutation(api.matchLifecycleActions.resumeFromHalftime, { matchId: f.matchId })).rejects.toThrow();
    await f.resume();
    const after = await f.state();
    expect(after.match).toMatchObject({ status: "live", currentQuarter: 2, quarterStartedAt: restart });
    expect(after.plans.get(change)).toBe("executed");
    expect(after.plans.get(positions)).toBe("executed");
    expect(after.plans.get(withdrawn)).toBe("skipped");
    expect(after.plans.get(later)).toBe("pending");
    expect(after.plans.get(untimed)).toBe("pending");
    expect(after.players.get(a)).toMatchObject({ onField: false, minutesPlayed: 30.5 });
    expect(after.players.get(a)?.lastSubbedInAt).toBeUndefined();
    expect(after.players.get(b)).toMatchObject({ onField: true, fieldSlotIndex: 1, lastSubbedInAt: restart });
    expect(after.players.get(d)).toMatchObject({ onField: true, fieldSlotIndex: 2, lastSubbedInAt: restart });
    expect(after.players.get(c)?.onField).toBe(false);
    const changes = after.events.filter(e => e.type === "sub_out" || e.type === "sub_in");
    expect(changes).toHaveLength(2);
    for (const event of changes) expect(event).toMatchObject({ quarter: 2, gameSecond: 1800, matchMs: 1800000, timestamp: restart });
    expect(changes.find(e => e.type === "sub_out")).toMatchObject({ playerId: a, relatedPlayerId: d });
    expect(changes.find(e => e.type === "sub_in")).toMatchObject({ playerId: d, relatedPlayerId: a });
    vi.setSystemTime(restart + minute);
    await f.resume();
    const retried = await f.state();
    expect(retried.match?.quarterStartedAt).toBe(restart);
    expect(retried.events).toEqual(after.events);
  });

  it("keeps the break and prepared plan intact when the end-of-half command is retried", async () => {
    const f = await liveMatch();
    const change = await f.add(f.starters[0], f.bench[0], 30);
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    const atBreak = await f.state();
    vi.setSystemTime(kickoff + 31 * minute);
    await f.endPeriod();
    const retried = await f.state();
    expect(retried.match).toEqual(atBreak.match);
    expect(retried.events).toEqual(atBreak.events);
    expect(retried.players).toEqual(atBreak.players);
    expect(retried.plans.get(change)).toBe("pending");
    await f.resume();
    expect((await f.state()).plans.get(change)).toBe("executed");
  });

  it.each([60, 80])("only executes halfway in a four-period match of %i minutes", async (regulation) => {
    const period = regulation / 4;
    const f = await liveMatch(4, regulation);
    const [a, b] = f.starters;
    const [c, d] = f.bench;
    const shortBreak = await f.add(a, c, period);
    const halfway = await f.coach.mutation(api.substitutionPlans.addPlanItem, {
      matchId: f.matchId, playerOutId: b, playerInId: d, targetQuarter: 3,
      ...(regulation === 80 ? { targetMinute: period * 2 } : {}),
    });
    vi.setSystemTime(kickoff + period * minute);
    await f.endPeriod();
    await f.resume();
    expect((await f.state()).plans.get(shortBreak)).toBe("pending");
    vi.setSystemTime(kickoff + 2 * period * minute);
    await f.endPeriod();
    const atBreak = await f.state();
    const scheduledRestart = atBreak.match?.scheduledBreakEndAt;
    const auto = (expectedBreakEndAt: number) => f.t.mutation(internal.breakClockActions.autoResumeFromBreak, { matchId: f.matchId, expectedBreakEndAt });
    vi.setSystemTime(kickoff + (2 * period + 15) * minute);
    if (regulation === 60) {
      // 4 x 15 has a built-in 15-minute halftime timer.
      expect(scheduledRestart).toBe(Date.now());
      await f.t.run(ctx => ctx.db.patch(f.matchId, { breakClockAutoStart: true }));
      await auto(Date.now() - minute);
      expect((await f.state()).match?.status).toBe("halftime");
      await auto(Date.now());
    } else {
      await f.resume();
    }
    const result = await f.state();
    expect(result.plans.get(shortBreak)).toBe("pending");
    expect(result.plans.get(halfway)).toBe("executed");
    expect(result.events.filter(e => e.type === "sub_in")).toMatchObject([{ quarter: 3, gameSecond: 2 * period * 60, playerId: d }]);
    await auto(Date.now());
    await f.resume();
    expect((await f.state()).events).toEqual(result.events);
  });

  it("keeps a position swap clicked in reverse order on the pitch during the break", async () => {
    const f = await liveMatch();
    const [a, b] = f.starters;
    const later = await f.add(a, b, 48, "positionSwap");
    const planned = await f.add(a, b, 30, "positionSwap");
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    await f.coach.mutation(api.matchLineupCore.swapFieldPositions, { matchId: f.matchId, playerAId: b, playerBId: a });
    expect((await f.state()).plans.get(planned)).toBe("executed");
    vi.setSystemTime(kickoff + 45 * minute);
    await f.resume();
    const result = await f.state();
    expect(result.plans.get(later)).toBe("pending");
    expect(result.players.get(a)?.fieldSlotIndex).toBe(2);
    expect(result.players.get(b)?.fieldSlotIndex).toBe(1);
  });

  it.each(["coach", "restart"])("closes a staged halftime substitution exactly once when confirmed by the %s", async (executor) => {
    const f = await liveMatch();
    const [out] = f.starters;
    const [incoming] = f.bench;
    const later = await f.add(out, incoming, 48);
    const planned = await f.add(out, incoming, 30);
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    const { stagedEventId } = await f.coach.mutation(api.matchPhase3Actions.stageSubstitution, {
      matchId: f.matchId, playerOutId: out, playerInId: incoming, correlationId: "stage",
    });
    if (!stagedEventId) throw new Error("Expected a staged substitution");
    const confirm = (correlationId: string) => f.coach.mutation(api.matchPhase3Actions.confirmSubstitution, {
      matchId: f.matchId, stagedEventId, correlationId,
    });
    vi.setSystemTime(kickoff + 35 * minute);
    if (executor === "coach") {
      await confirm("coach-confirm");
      const manuallyConfirmed = await f.state();
      expect(manuallyConfirmed.plans.get(planned)).toBe("executed");
      expect(manuallyConfirmed.players.get(incoming)?.lastSubbedInAt).toBeUndefined();
    }
    const restart = kickoff + 45 * minute;
    vi.setSystemTime(restart);
    await f.resume();
    const result = await f.state();
    expect(result.plans.get(planned)).toBe("executed");
    expect(result.plans.get(later)).toBe("pending");
    expect(result.events.filter(e => e.stagedEventId === stagedEventId).map(e => e.type).sort()).toEqual(["sub_in", "sub_out", "substitution_executed"]);
    expect(result.events.filter(e => e.type === "sub_in" || e.type === "sub_out")).toHaveLength(2);
    expect(result.players.get(out)).toMatchObject({ onField: false, minutesPlayed: 30 });
    expect(result.players.get(incoming)).toMatchObject({ onField: true, lastSubbedInAt: restart, fieldSlotIndex: 1 });
    await expect(confirm("late-confirm")).rejects.toThrow("al bevestigd");
  });

  it("never credits a break interval to a player manually brought on and automatically taken off at the restart", async () => {
    const f = await liveMatch();
    const [a] = f.starters;
    const [c, d] = f.bench;
    const manual = await f.add(a, c, 30);
    const replacement = await f.add(c, d, 30);
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    vi.setSystemTime(kickoff + 35 * minute);
    await f.coach.mutation(api.substitutionPlans.executePlanItem, { planId: manual });
    const restart = kickoff + 45 * minute;
    vi.setSystemTime(restart);
    await f.resume();
    const result = await f.state();
    expect(result.plans.get(replacement)).toBe("executed");
    expect(result.players.get(c)?.onField).toBe(false);
    expect(result.players.get(c)?.minutesPlayed ?? 0).toBe(0);
    expect(result.players.get(d)).toMatchObject({ onField: true, lastSubbedInAt: restart });
  });

  it.each([
    { situation: "both slots missing", firstSlot: undefined, secondSlot: undefined, keeper: false },
    { situation: "one slot missing", firstSlot: undefined, secondSlot: 2, keeper: false },
    { situation: "duplicate slots", firstSlot: 2, secondSlot: 2, keeper: false },
    { situation: "keeper flag", firstSlot: 1, secondSlot: 2, keeper: true },
    { situation: "keeper slot", firstSlot: 0, secondSlot: 2, keeper: false },
  ])("leaves $situation for the coach and applies an independent position swap", async ({ firstSlot, secondSlot, keeper }) => {
    const f = await liveMatch();
    const [a, b] = f.starters;
    const [c, d, substitute] = f.bench;
    const { players } = await f.state();
    await f.t.run(async ctx => {
      await ctx.db.patch(players.get(a)!._id, { fieldSlotIndex: firstSlot, isKeeper: keeper });
      await ctx.db.patch(players.get(b)!._id, { fieldSlotIndex: secondSlot });
      await ctx.db.patch(players.get(c)!._id, { onField: true, fieldSlotIndex: 7 });
      await ctx.db.patch(players.get(d)!._id, { onField: true, fieldSlotIndex: 8 });
    });
    const blockedSwap = await f.add(a, b, 30, "positionSwap");
    const keeperSubstitution = keeper || firstSlot === 0 ? await f.add(a, substitute, 30) : undefined;
    const valid = await f.add(c, d, 30, "positionSwap");
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    await f.resume();
    const result = await f.state();
    expect(result.plans.get(blockedSwap)).toBe("pending");
    if (keeperSubstitution) expect(result.plans.get(keeperSubstitution)).toBe("pending");
    expect(result.players.get(a)?.fieldSlotIndex).toBe(firstSlot);
    expect(result.players.get(b)?.fieldSlotIndex).toBe(secondSlot);
    expect(result.players.get(substitute)?.onField).toBe(false);
    expect(result.plans.get(valid)).toBe("executed");
    expect(result.players.get(c)?.fieldSlotIndex).toBe(8);
    expect(result.players.get(d)?.fieldSlotIndex).toBe(7);
  });

  it("leaves inapplicable rows pending, respects manually executed rows and still performs a valid later row", async () => {
    const f = await liveMatch();
    const [a, b] = f.starters;
    const [c, d, e] = f.bench;
    const manual = await f.add(a, c, 30);
    const stale = await f.add(a, d, 30);
    const unavailable = await f.add(b, e, 30);
    const valid = await f.add(b, d, 30);
    vi.setSystemTime(kickoff + 30 * minute);
    await f.endPeriod();
    const incoming = (await f.state()).players.get(e)!;
    await f.t.run(ctx => ctx.db.patch(incoming._id, { injured: true }));
    await f.coach.mutation(api.substitutionPlans.executePlanItem, { planId: manual });
    vi.setSystemTime(kickoff + 45 * minute);
    await f.resume();
    const result = await f.state();
    expect(result.plans.get(manual)).toBe("executed");
    expect(result.plans.get(stale)).toBe("pending");
    expect(result.plans.get(unavailable)).toBe("pending");
    expect(result.plans.get(valid)).toBe("executed");
    expect(result.events.filter(e => e.type === "sub_out").map(e => e.playerId)).toEqual([a, b]);
    expect(result.players.get(c)).toMatchObject({ onField: true, lastSubbedInAt: kickoff + 45 * minute });
  });
});
