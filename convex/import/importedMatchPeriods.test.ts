// @vitest-environment node
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "../_generated/api";
import schema from "../schema";
import { resolveImportedMatchPeriods } from "./importedMatchPeriods";

const modules = {
  "./_generated/server.ts": () => import("../_generated/server"),
  "./import/importMatches.ts": () => import("./importMatches"),
  "./import/sportlinkUpsert.ts": () => import("./sportlinkUpsert"),
  "./import/syncWedstrijdenToMatches.ts": () => import("./syncWedstrijdenToMatches"),
};

describe("resolveImportedMatchPeriods", () => {
  it.each([
    [{ teamSlug: "JO 11-2" }, 4],
    [{ teamSlug: "O12-1" }, 4],
    [{ teamSlug: "mo11-1" }, 4],
    [{ teamSlug: "O13-2JM", matchType: "competitie" }, 2],
    [{ teamSlug: "jo19-1" }, 2],
    [{ teamSlug: "DIA 1 (zon)" }, 2],
    [{ teamSlug: "vr2" }, 2],
    [{ teamSlug: "team-42", teamName: "DIA JO15-1" }, 2],
    [{ teamSlug: "jo13-2", matchType: "beker" }, undefined],
    [{ teamSlug: "jo13-2", matchType: "beker", competition: "11 tegen 11" }, 2],
    [{ teamSlug: "jo13-2", competition: "Pilot O13 9x9" }, undefined],
    [{ teamSlug: "jo13-2", competition: "District Noord" }, undefined],
    [{ teamSlug: "jo13-2", competition: "O13 8×8" }, 4],
    [{ teamSlug: "jo11-2", competition: "11v11" }, 2],
    [{ teamSlug: "jo13-2", competition: "9-tal", teamName: "DIA JO13-2 11-tal" }, undefined],
    [{ teamSlug: "mo15-1" }, undefined],
    [{ teamSlug: "mo15-1", competition: "MO15 Hoofdklasse" }, 2],
    [{ teamSlug: "mo17-1", competition: "MO17 1e klasse" }, 2],
    [{ teamSlug: "mo17-1", competition: "MO17 2e klasse" }, undefined],
    [{ teamSlug: "mo15-1", competition: "MO15 hoofdklasse", matchType: "beker" }, undefined],
    [{ teamSlug: "mo15-1", competition: "11-tal" }, 2],
    [{ teamSlug: "jo9-2" }, undefined],
    [{ teamSlug: "35+1" }, undefined],
    [{ teamSlug: "onbekend" }, undefined],
  ])("resolves %j to %s", (format, periods) => {
    expect(resolveImportedMatchPeriods(format)).toBe(periods);
  });
});

const kickoff = Date.UTC(2026, 11, 12, 12);

async function seedImports() {
  const t = convexTest(schema, modules);
  const teamIds = await t.run(async (ctx) => {
    const clubId = await ctx.db.insert("clubs", { name: "DIA", slug: "dia", createdAt: 1 });
    const teamIds = await Promise.all(
      ["jo13-2", "jo11-1", "mo15-1"].map((slug) =>
        ctx.db.insert("teams", { clubId, name: slug.toUpperCase(), slug, createdAt: 1 }),
      ),
    );
    await ctx.db.insert("coaches", {
      name: "Testcoach",
      email: "coach@example.test",
      teamIds,
      createdAt: 1,
    });
    await ctx.db.insert("userAccess", {
      email: "admin@example.test",
      roles: ["admin"],
      active: true,
      source: "admin_manual",
      createdAt: 1,
      lastSyncedAt: 1,
      updatedAt: 1,
    });
    return teamIds;
  });
  return {
    t,
    admin: t.withIdentity({ subject: "test-admin", email: "admin@example.test" }),
    teamIds,
  };
}

describe("imported match period defaults", () => {
  it("sets match periods in the scheduled Sportlink and VoetbalAssist sync", async () => {
    const { t, teamIds } = await seedImports();
    const existingId = await t.run(async (ctx) => {
      const base = {
        datum: "2026-12-12",
        tijd: "13:00",
        datum_ms: kickoff,
        status: "gepland",
        type: "competitie",
        categorie: "",
        leeftijd: 0,
        veld: "",
        scheidsrechter: "",
      };
      await ctx.db.insert("wedstrijden", {
        ...base,
        voetbalassist_id: 1,
        thuisteam: "DIA O13-2JM",
        uitteam: "Testtegenstander",
        dia_team: "jo13-2",
        status: "gespeeld",
        thuis_goals: 1,
        uit_goals: 0,
      });
      await ctx.db.insert("wedstrijden", {
        ...base,
        voetbalassist_id: 2,
        thuisteam: "DIA JO11-1",
        uitteam: "Testclub",
        dia_team: "jo11-1",
      });
      await ctx.db.insert("wedstrijden", {
        ...base,
        voetbalassist_id: -3,
        thuisteam: "DIA JO13-2",
        uitteam: "Bestaande tegenstander",
        dia_team: "jo13-2",
        sportlink_wedstrijdcode: "3",
      });
      return ctx.db.insert("matches", {
        teamId: teamIds[0],
        publicCode: "TEST01",
        opponent: "Bestaande tegenstander",
        isHome: true,
        status: "scheduled",
        scheduledAt: kickoff,
        sportlinkWedstrijdcode: "3",
        currentQuarter: 1,
        quarterCount: 4,
        regulationDurationMinutes: 64,
        homeScore: 0,
        awayScore: 0,
        showLineup: false,
        createdAt: 1,
      });
    });

    await t.mutation(internal.import.syncWedstrijdenToMatches.syncAllInternal, {});

    const matches = await t.run((ctx) => ctx.db.query("matches").collect());
    expect(matches.find((match) => match.opponent === "Testtegenstander"))
      .toMatchObject({ status: "finished", quarterCount: 2, currentQuarter: 2 });
    expect(matches.find((match) => match.opponent === "Testclub"))
      .toMatchObject({ status: "scheduled", quarterCount: 4, currentQuarter: 1 });
    expect(matches.find((match) => match._id === existingId))
      .toMatchObject({ quarterCount: 4, currentQuarter: 1, regulationDurationMinutes: 64 });
  });

  it("sets match periods when upserting new Sportlink matches directly", async () => {
    const { t, admin } = await seedImports();
    const { matchId } = await admin.mutation(api.import.sportlinkUpsert.upsertBySportlinkCode, {
      dryRun: false,
      teamSlug: "jo13-2",
      sportlinkWedstrijdcode: "1000",
      opponent: "Testclub",
      scheduledAt: kickoff,
      isHome: false,
      finished: true,
    });

    expect(matchId).toBeDefined();
    expect(await t.run((ctx) => ctx.db.get(matchId!)))
      .toMatchObject({ status: "finished", quarterCount: 2, currentQuarter: 2 });
  });

  it("sets match periods in the manual import and preserves the ambiguous fallback", async () => {
    const { t, admin } = await seedImports();
    const fixture = {
      opponent: "Testclub",
      date: new Date(kickoff).toISOString(),
      isHome: true,
      finished: true,
    };
    for (const teamSlug of ["jo13-2", "mo15-1"]) {
      await admin.mutation(api.import.importMatches.importMatchBatch, {
        teamSlug,
        dryRun: false,
        matches: [fixture],
      });
    }

    const matches = await t.run((ctx) => ctx.db.query("matches").collect());
    expect(matches.map(({ quarterCount, currentQuarter }) => [quarterCount, currentQuarter]))
      .toEqual([[2, 2], [4, 4]]);
  });
});
