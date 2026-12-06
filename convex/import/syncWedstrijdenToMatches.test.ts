// @vitest-environment node
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "../_generated/api";
import schema from "../schema";
import { mergeSportlinkFixtures } from "./sportlinkFixturesMapper";
import { hasManualResult } from "./syncWedstrijdenToMatches";

describe("syncWedstrijdenToMatches.hasManualResult", () => {
  it("returns false for a clean scheduled match without a score", () => {
    expect(
      hasManualResult({
        status: "scheduled",
        homeScore: 0,
        awayScore: 0,
        finishedAt: undefined,
      })
    ).toBe(false);
  });

  it("returns true when a scheduled match already has a manual score", () => {
    expect(
      hasManualResult({
        status: "scheduled",
        homeScore: 2,
        awayScore: 1,
        finishedAt: undefined,
      })
    ).toBe(true);
  });

  it("returns true for a finished match, including 0-0", () => {
    expect(
      hasManualResult({
        status: "finished",
        homeScore: 0,
        awayScore: 0,
        finishedAt: 123,
      })
    ).toBe(true);
  });
});

describe("Sportlink match identifiers", () => {
  it("backfills and preserves the official number without exposing it to spectators", async () => {
    const t = convexTest(schema, {
      "../_generated/server.ts": () => import("../_generated/server"),
      "../matches.ts": () => import("../matches"),
      "../refereeQueries.ts": () => import("../refereeQueries"),
      "../import/importWedstrijden.ts": () => import("./importWedstrijden"),
      "../import/syncWedstrijdenToMatches.ts": () => import("./syncWedstrijdenToMatches"),
    });
    const date = "2026-08-29T08:30:00+02:00";
    const scheduledAt = Date.parse(date);
    const refereeEmail = "referee@example.test";
    const legacyMatchId = await t.run(async (ctx) => {
      const clubId = await ctx.db.insert("clubs", {
        name: "DIA", slug: "dia", createdAt: scheduledAt,
      });
      const teamId = await ctx.db.insert("teams", {
        clubId, name: "JO13-2", slug: "jo13-2", createdAt: scheduledAt,
      });
      const refereeId = await ctx.db.insert("referees", {
        name: "Scheidsrechter", email: refereeEmail, active: true, createdAt: scheduledAt,
      });
      return ctx.db.insert("matches", {
        teamId, refereeId, scheduledAt, createdAt: scheduledAt,
        publicCode: "123456", opponent: "Rival O13-2", isHome: true,
        status: "scheduled", currentQuarter: 1, quarterCount: 2,
        homeScore: 0, awayScore: 0, showLineup: false,
      });
    });
    const referee = t.withIdentity({ subject: "referee", email: refereeEmail });
    const detail = () => referee.query(api.refereeQueries.getForReferee, { matchId: legacyMatchId });
    const legacy = await detail();
    expect(legacy?.id).toBe(legacyMatchId);
    expect(legacy?.sportlinkWedstrijdcode).toBeUndefined();
    expect(legacy?.sportlinkWedstrijdnummer).toBeUndefined();

    const fixture = {
      wedstrijdcode: 20728026,
      wedstrijddatum: date,
      thuisteam: "DIA O13-2JM",
      uitteam: "Rival O13-2",
    };
    const fixtures = mergeSportlinkFixtures([
      { ...fixture, wedstrijdnummer: 47031 },
      {
        ...fixture,
        wedstrijdcode: 20728027,
        wedstrijdnummer: 47032,
        wedstrijddatum: "2026-08-29T10:30:00+02:00",
      },
    ]);
    await t.mutation(internal.import.importWedstrijden.importWedstrijdenBatch, {
      wedstrijden: [...fixtures.values()],
    });
    const sync = await t.mutation(internal.import.syncWedstrijdenToMatches.syncAllInternal, {});
    expect(sync.created).toBe(1);
    const newMatch = await t.run((ctx) => ctx.db.query("matches")
      .withIndex("by_sportlink_code", (q) => q.eq("sportlinkWedstrijdcode", "20728027"))
      .unique());
    expect(newMatch?._id).not.toBe(legacyMatchId);
    expect(newMatch?.sportlinkWedstrijdnummer).toBe("47032");
    expect(await detail()).toMatchObject({
      sportlinkWedstrijdcode: "20728026",
      sportlinkWedstrijdnummer: "47031",
    });

    await t.mutation(internal.import.importWedstrijden.clearWedstrijden, {});
    await t.mutation(internal.import.importWedstrijden.importWedstrijdenBatch, {
      wedstrijden: [...mergeSportlinkFixtures([{ ...fixture, uitslag: "2 - 0" }]).values()],
    });
    const refresh = await t.mutation(internal.import.syncWedstrijdenToMatches.syncAllInternal, {});
    expect(refresh.created).toBe(0);
    expect(await detail()).toMatchObject({
      status: "finished", homeScore: 2, awayScore: 0,
      sportlinkWedstrijdcode: "20728026", sportlinkWedstrijdnummer: "47031",
    });
    expect(await t.query(api.refereeQueries.getForReferee, { matchId: legacyMatchId })).toBeNull();
    const publicMatch = await t.query(api.matches.getByPublicCode, { code: "123456" });
    expect(publicMatch).toMatchObject({ status: "finished", homeScore: 2 });
    expect(publicMatch).not.toHaveProperty("sportlinkWedstrijdcode");
    expect(publicMatch).not.toHaveProperty("sportlinkWedstrijdnummer");
  });
});
