// @vitest-environment node
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = {
  "./teams.ts": () => import("./teams"),
  "./_generated/server.ts": () => import("./_generated/server"),
};

async function seedHistory() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const scheduledAt = Date.UTC(2026, 8, 12, 10);
    const clubId = await ctx.db.insert("clubs", {
      name: "Testclub",
      slug: "testclub",
      createdAt: 1,
    });
    const teamId = await ctx.db.insert("teams", {
      clubId,
      name: "Testteam",
      slug: "testteam",
      createdAt: 1,
    });
    const matchId = await ctx.db.insert("matches", {
      teamId,
      publicCode: "TEST01",
      opponent: "Testtegenstander",
      isHome: true,
      homeScore: 4,
      awayScore: 0,
      scheduledAt,
      finishedAt: scheduledAt + 3_600_000,
      status: "finished",
      currentQuarter: 4,
      quarterCount: 4,
      showLineup: false,
      createdAt: 1,
    });
    const scorer = await ctx.db.insert("players", {
      teamId,
      name: "Dani SpelerEen",
      active: true,
      createdAt: 1,
    });
    const assister = await ctx.db.insert("players", {
      teamId,
      name: "Charlie SpelerTwee",
      active: true,
      createdAt: 1,
    });
    const privatePlayer = await ctx.db.insert("players", {
      teamId,
      name: "Alex SpelerDrie",
      active: true,
      createdAt: 1,
    });
    await ctx.db.insert("playerConsents", {
      playerId: privatePlayer,
      teamId,
      consentType: "public_display",
      status: "revoked",
      documentVersion: "test",
      token: "fixture-token",
      createdAt: 1,
      updatedAt: 2,
    });
    for (const playerId of [scorer, assister, privatePlayer]) {
      await ctx.db.insert("matchPlayers", {
        matchId,
        playerId,
        isKeeper: false,
        onField: true,
        minutesPlayed: 23.456,
        createdAt: 1,
      });
    }

    const firstGoal = await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal",
      playerId: scorer,
      relatedPlayerId: assister,
      quarter: 1,
      timestamp: 10,
      createdAt: 10,
    });
    await ctx.db.insert("matchEvents", {
      matchId,
      type: "assist",
      playerId: assister,
      relatedPlayerId: scorer,
      quarter: 1,
      timestamp: 10,
      createdAt: 10,
    });
    const enrichedGoal = await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal",
      quarter: 2,
      displayMinute: 25,
      timestamp: 20,
      createdAt: 20,
    });
    await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal_enrichment",
      targetEventId: enrichedGoal,
      playerId: privatePlayer,
      relatedPlayerId: privatePlayer,
      quarter: 2,
      timestamp: 30,
      createdAt: 30,
    });
    await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal_enrichment",
      targetEventId: enrichedGoal,
      playerId: scorer,
      relatedPlayerId: assister,
      quarter: 2,
      timestamp: 40,
      createdAt: 40,
    });
    const privateGoal = await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal",
      playerId: privatePlayer,
      relatedPlayerId: assister,
      quarter: 3,
      timestamp: 50,
      createdAt: 50,
    });
    const privateAssist = await ctx.db.insert("matchEvents", {
      matchId,
      type: "goal",
      playerId: scorer,
      relatedPlayerId: privatePlayer,
      quarter: 4,
      timestamp: 60,
      createdAt: 60,
    });
    return { teamId, matchId, scheduledAt, scorer, assister, privatePlayer, firstGoal, enrichedGoal, privateGoal, privateAssist };
  });
  return { t, ids };
}

describe("public team match history", () => {
  it("projects each goal once, credits the latest enrichment and redacts player names", async () => {
    const { t, ids } = await seedHistory();
    const history = await t.query(api.teams.getMatchHistory, {
      teamId: ids.teamId,
      seasonKey: "2026-2027",
    });
    expect(history).toHaveLength(1);
    const [match] = history;
    expect(match).toMatchObject({
      id: ids.matchId,
      scheduledAt: ids.scheduledAt,
      finishedAt: ids.scheduledAt + 3_600_000,
      scorers: ["Dani (3x)"],
      playingTime: [
        { playerId: ids.scorer, playerName: "Dani", minutesPlayed: 23.5 },
        { playerId: ids.assister, playerName: "Charlie", minutesPlayed: 23.5 },
      ],
    });
    expect(match.goalEvents.map((e) => e.eventId)).toEqual([
      ids.firstGoal, ids.enrichedGoal, ids.privateGoal, ids.privateAssist,
    ]);
    expect(match.goalEvents[0]).toMatchObject({ playerId: ids.scorer, playerName: "Dani", relatedPlayerId: ids.assister, relatedPlayerName: "Charlie" });
    expect(match.goalEvents[1]).toMatchObject({ playerId: ids.scorer, playerName: "Dani", relatedPlayerId: ids.assister, relatedPlayerName: "Charlie", displayMinute: 25, timestamp: 20 });
    expect(match.goalEvents[2]).toMatchObject({ playerId: null, playerName: null, relatedPlayerId: ids.assister, relatedPlayerName: "Charlie" });
    expect(match.goalEvents[3]).toMatchObject({ playerId: ids.scorer, playerName: "Dani", relatedPlayerId: null, relatedPlayerName: null });
    expect(JSON.stringify(history)).not.toContain(ids.privatePlayer);
    expect(JSON.stringify(history)).not.toMatch(/Speler(Een|Twee|Drie)|Alex/);
  });

  it("ranks every visible scorer by goals and returns only first names", async () => {
    const { t, ids } = await seedHistory();
    await t.run(async (ctx) => {
      for (const [index, name] of ["Mika SpelerVier", "Robin SpelerVijf", "Sam SpelerZes"].entries()) {
        const playerId = await ctx.db.insert("players", { teamId: ids.teamId, name, active: true, createdAt: 1 });
        await ctx.db.insert("matchEvents", {
          matchId: ids.matchId,
          type: "goal",
          playerId,
          quarter: 4,
          timestamp: 70 + index,
          createdAt: 70 + index,
        });
      }
      await ctx.db.patch(ids.matchId, { homeScore: 7 });
    });
    const stats = await t.query(api.teams.getSeasonStats, { teamId: ids.teamId });

    expect(stats.matchesPlayed).toBe(1);
    expect(stats.topScorers.map(({ name, goals }) => [name, goals])).toEqual([
      ["Dani", 3], ["Mika", 1], ["Robin", 1], ["Sam", 1],
    ]);
  });
});
