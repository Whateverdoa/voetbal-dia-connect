// @vitest-environment node
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { describe, expect, it } from "vitest";
import type { Doc, Id } from "../_generated/dataModel";
import schema from "../schema";

const modules = {
  "./import/repairImportedMatchPeriods.ts": () => import("./repairImportedMatchPeriods"),
  "./_generated/server.ts": () => import("../_generated/server"),
};
const preview = makeFunctionReference<"query">("import/repairImportedMatchPeriods:preview");
const apply = makeFunctionReference<"mutation">("import/repairImportedMatchPeriods:apply");
const kickoff = Date.UTC(2026, 11, 12, 9);
const hour = 3600000;

type FixtureOptions = {
  match?: Partial<Doc<"matches">>;
  source?: Partial<Doc<"wedstrijden">>;
  teamSlug?: string;
  sportlink?: boolean;
};

async function setup({ match, source, teamSlug = "jo13-2", sportlink = true }: FixtureOptions = {}) {
  const t = convexTest(schema, modules);
  const ids = await t.run(async ctx => {
    const clubId = await ctx.db.insert("clubs", { name: "DIA", slug: "dia", createdAt: 1 });
    const teamId = await ctx.db.insert("teams", { clubId, name: teamSlug.toUpperCase(), slug: teamSlug, createdAt: 1 });
    const coachId = await ctx.db.insert("coaches", { name: "Testcoach", teamIds: [teamId], createdAt: 1 });
    const refereeId = await ctx.db.insert("referees", { name: "Testscheidsrechter", active: true, createdAt: 1 });
    const matchId = await ctx.db.insert("matches", {
      teamId,
      coachId,
      refereeId,
      publicCode: "TEST01",
      opponent: "Testclub",
      isHome: true,
      scheduledAt: kickoff,
      status: "scheduled",
      quarterCount: 4,
      currentQuarter: 1,
      homeScore: 0,
      awayScore: 0,
      showLineup: false,
      createdAt: kickoff - hour,
      ...(sportlink ? { sportlinkWedstrijdcode: "10001" } : {}),
      ...match,
    });
    const fixtureId = await ctx.db.insert("wedstrijden", {
      voetbalassist_id: 10001,
      datum: "2026-12-12",
      tijd: "10:00",
      datum_ms: kickoff,
      thuisteam: `DIA ${teamSlug.toUpperCase()}`,
      uitteam: "Testclub",
      status: "gepland",
      type: "competitie",
      categorie: "testcompetitie",
      leeftijd: 0,
      dia_team: teamSlug,
      veld: "Veld 1",
      scheidsrechter: "",
      ...(sportlink ? { sportlink_wedstrijdcode: "10001" } : {}),
      ...source,
    });
    const playerId = await ctx.db.insert("players", { teamId, name: "Testspeler", active: true, createdAt: 1 });
    const matchPlayerId = await ctx.db.insert("matchPlayers", {
      matchId, playerId, isKeeper: false, onField: true, fieldSlotIndex: 1, createdAt: 1,
    });
    return { matchId, matchPlayerId, playerId, fixtureId };
  });
  return {
    t,
    ...ids,
    read: () => t.run(async ctx => ({ match: await ctx.db.get(ids.matchId), player: await ctx.db.get(ids.matchPlayerId) })),
    preview: (numItems = 25) => t.query(preview, { paginationOpts: { cursor: null, numItems } }),
    apply: (matchIds: Id<"matches">[] = [ids.matchId]) => t.mutation(apply, { matchIds }),
  };
}

describe("repair of imported 11-a-side match periods", () => {
  it.each([undefined, 80])("keeps the existing total duration of %s and changes only the period count", async regulationDurationMinutes => {
    const f = await setup({ match: { status: "lineup", regulationDurationMinutes, formationId: "11v11_1-4-3-3" } });
    const before = await f.read();
    const checked = await f.preview();
    expect(checked.page).toEqual([{ matchId: f.matchId, verdict: "eligible" }]);
    expect(await f.read()).toEqual(before);

    expect(await f.apply([f.matchId, f.matchId])).toEqual({
      repaired: 1,
      results: [{ matchId: f.matchId, verdict: "repaired" }],
    });
    expect(await f.read()).toEqual({ ...before, match: { ...before.match, quarterCount: 2 } });
    expect(await f.apply()).toEqual({ repaired: 0, results: [{ matchId: f.matchId, verdict: "not_four_periods" }] });
    expect(await f.t.run(ctx => ctx.db.query("refereeNotifications").collect())).toEqual([]);
  });

  it("accepts a unique old VoetbalAssist fixture at the exact kickoff", async () => {
    const f = await setup({ sportlink: false, match: { opponent: "TESTCLUB" } });
    expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "eligible" }]);
    expect((await f.apply()).repaired).toBe(1);
  });

  it.each([
    { source: { datum_ms: kickoff + 60000 } },
    { source: { uitteam: "Andere club" } },
    { source: { thuisteam: "Testclub", uitteam: "DIA JO13-2" } },
    { source: { sportlink_wedstrijdcode: "Ander bronnummer" } },
  ])("rejects an old fixture link when exact provenance is absent", async ({ source }) => {
    const f = await setup({ sportlink: false, source });
    expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "unconfirmed_fixture" }]);
    expect((await f.apply()).repaired).toBe(0);
  });

  it("rejects a fixture linked to duplicate local rows and paginates without dropping either match", async () => {
    const f = await setup({ sportlink: false });
    const duplicate = await f.t.run(async ctx => {
      const { teamId, opponent, isHome, scheduledAt } = (await ctx.db.get(f.matchId))!;
      return await ctx.db.insert("matches", {
        teamId, opponent, isHome, scheduledAt, publicCode: "TEST02", status: "scheduled",
        quarterCount: 4, currentQuarter: 1, homeScore: 0, awayScore: 0, showLineup: false, createdAt: 1,
      });
    });
    const first = await f.preview(1);
    expect(first.isDone).toBe(false);
    const second = await f.t.query(preview, { paginationOpts: { cursor: first.continueCursor, numItems: 1 } });
    expect([...first.page, ...second.page]).toEqual([
      { matchId: f.matchId, verdict: "unconfirmed_fixture" },
      { matchId: duplicate, verdict: "unconfirmed_fixture" },
    ]);
    expect((await f.apply([f.matchId, duplicate])).repaired).toBe(0);
  });

  it.each([
    { source: { type: "beker" } },
    { match: { formationId: "8v8_1-3-3-1" } },
  ] satisfies FixtureOptions[])("does not convert a four-period match with incompatible format evidence", async options => {
    const f = await setup(options);
    expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "unconfirmed_format" }]);
    expect((await f.apply()).repaired).toBe(0);
  });

  it.each([{ teamSlug: "jo12-2" }, { source: { categorie: "8v8 testcompetitie" } }])(
    "recognizes imported eight-a-side matches already on four periods", async options => {
      const f = await setup(options);
      expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "four_period_format" }]);
      expect((await f.apply()).repaired).toBe(0);
    },
  );

  it("repairs an import-only finished match while preserving score and synthetic timestamps", async () => {
    const f = await setup({
      match: { status: "finished", currentQuarter: 4, homeScore: 2, awayScore: 1, startedAt: kickoff, finishedAt: kickoff + hour },
      source: { status: "gespeeld", thuis_goals: 2, uit_goals: 1 },
    });
    const before = await f.read();
    expect((await f.apply()).repaired).toBe(1);
    expect(await f.read()).toEqual({ ...before, match: { ...before.match, quarterCount: 2, currentQuarter: 2 } });
  });

  it("leaves a finished match with historical clock events intact even if the source result matches", async () => {
    const f = await setup({
      match: { status: "finished", currentQuarter: 4, homeScore: 2, awayScore: 1, startedAt: kickoff, finishedAt: kickoff + hour },
      source: { status: "gespeeld", thuis_goals: 2, uit_goals: 1 },
    });
    const eventId = await f.t.run(ctx => ctx.db.insert("matchEvents", {
      matchId: f.matchId, type: "quarter_start", quarter: 3, gameSecond: 1800, timestamp: kickoff + 1800000, createdAt: kickoff + 1800000,
    }));
    expect((await f.apply()).results).toEqual([{ matchId: f.matchId, verdict: "clock_or_history" }]);
    expect((await f.read()).match?.quarterCount).toBe(4);
    expect(await f.t.run(ctx => ctx.db.get(eventId))).toMatchObject({ quarter: 3, gameSecond: 1800 });
  });

  it.each([
    { status: "live" },
    { quarterStartedAt: kickoff },
    { startedAt: kickoff },
    { homeScore: 1 },
  ] satisfies Partial<Doc<"matches">>[])("rechecks match history and status after preview", async patch => {
    const f = await setup();
    expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "eligible" }]);
    await f.t.run(ctx => ctx.db.patch(f.matchId, patch));
    expect((await f.apply()).results).toEqual([{ matchId: f.matchId, verdict: "clock_or_history" }]);
    expect((await f.read()).match?.quarterCount).toBe(4);
  });

  it("leaves a plan added after preview at its original quarter boundary", async () => {
    const f = await setup();
    expect((await f.preview()).page).toEqual([{ matchId: f.matchId, verdict: "eligible" }]);
    const planId = await f.t.run(async ctx => {
      const player = (await ctx.db.get(f.playerId))!;
      const playerInId = await ctx.db.insert("players", { teamId: player.teamId, name: "Testwissel", active: true, createdAt: 1 });
      return await ctx.db.insert("substitutionPlans", {
        matchId: f.matchId, sequence: 0, targetQuarter: 2, playerOutId: f.playerId, playerInId, status: "pending", createdAt: 1, updatedAt: 1,
      });
    });
    expect((await f.apply()).results).toEqual([{ matchId: f.matchId, verdict: "substitution_plan" }]);
    expect(await f.t.run(ctx => ctx.db.get(planId))).toMatchObject({ targetQuarter: 2, status: "pending" });
    expect((await f.read()).match?.quarterCount).toBe(4);
  });

  it("skips recorded playing time and cancelled matches", async () => {
    const f = await setup();
    await f.t.run(ctx => ctx.db.patch(f.matchPlayerId, { minutesPlayed: 15 }));
    expect((await f.apply()).results).toEqual([{ matchId: f.matchId, verdict: "clock_or_history" }]);
    await f.t.run(ctx => ctx.db.patch(f.matchId, { cancelledAt: kickoff }));
    expect((await f.apply()).results).toEqual([{ matchId: f.matchId, verdict: "cancelled" }]);
  });

  it("rejects unbounded previews and apply batches", async () => {
    const f = await setup();
    await expect(f.preview(26)).rejects.toThrow("controlepagina");
    await expect(f.apply([])).rejects.toThrow("beoordeelde wedstrijd-ID's");
    await expect(f.apply(Array.from({ length: 26 }, () => f.matchId))).rejects.toThrow("beoordeelde wedstrijd-ID's");
    expect((await f.read()).match?.quarterCount).toBe(4);
  });
});
