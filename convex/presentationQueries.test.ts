// @vitest-environment node
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = {
  "./presentationQueries.ts": () => import("./presentationQueries"),
  "./_generated/server.ts": () => import("./_generated/server"),
};
const { getMatchPresentation, getTeamPresentation, getTeamDeckPublic } =
  api.presentationQueries;
const ownMatch = { publicCode: "TEST01" };
const ownTeam = { teamSlug: "test-team" };
const otherMatch = { publicCode: "TEST02" };
const otherTeam = { teamSlug: "other-team" };

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async ({ db }) => {
    const auditTimes = { createdAt: 1, updatedAt: 1, lastSyncedAt: 1 };
    const clubId = await db.insert("clubs", { name: "Testclub", slug: "test", createdAt: 1 });
    const otherClubId = await db.insert("clubs", { name: "Andere club", slug: "other", createdAt: 1 });
    const teamId = await db.insert("teams", {
      clubId, name: "Testteam", slug: ownTeam.teamSlug, isSelectionTeam: true, createdAt: 1,
    });
    const otherTeamId = await db.insert("teams", {
      clubId: otherClubId, name: "Ander team", slug: otherTeam.teamSlug, createdAt: 1,
    });
    const coachId = await db.insert("coaches", {
      name: "Testcoach", email: "coach@example.test", teamIds: [teamId], createdAt: 1,
    });
    const coachAccessId = await db.insert("userAccess", {
      email: "coach@example.test", roles: ["coach"], coachId, active: true,
      source: "admin_manual", ...auditTimes,
    });
    await db.insert("coaches", {
      name: "Andere coach", email: "other-coach@example.test", teamIds: [otherTeamId], createdAt: 1,
    });
    await db.insert("userAccess", {
      email: "admin@example.test", roles: ["admin"], active: true,
      source: "admin_manual", ...auditTimes,
    });
    await db.insert("referees", {
      name: "Testscheidsrechter", email: "referee@example.test", active: true, createdAt: 1,
    });
    const customFormationTemplateId = await db.insert("formationTemplates", {
      teamId, name: "Testformatie", kind: "8v8", structure: "1-3-3-1", active: true,
      slots: [{ id: 0, x: 50, y: 95, position: "K" }], createdAt: 1, updatedAt: 1,
    });
    const matchFields = {
      coachId, opponent: "Testtegenstander", isHome: true, status: "scheduled" as const,
      currentQuarter: 1, quarterCount: 2, homeScore: 0, awayScore: 0, showLineup: false, createdAt: 1,
    };
    const matchId = await db.insert("matches", {
      ...matchFields, teamId, publicCode: ownMatch.publicCode, customFormationTemplateId,
    });
    await db.insert("matches", {
      ...matchFields, teamId: otherTeamId, publicCode: otherMatch.publicCode,
    });
    const playerOutId = await db.insert("players", { teamId, name: "Ari Testspeler", active: true, createdAt: 1 });
    const playerInId = await db.insert("players", { teamId, name: "Bo Testspeler", active: true, createdAt: 1 });
    await db.insert("matchPlayers", { matchId, playerId: playerOutId, onField: true, isKeeper: true, createdAt: 1 });
    await db.insert("matchPlayers", { matchId, playerId: playerInId, onField: false, isKeeper: false, injured: true, createdAt: 1 });
    await db.insert("substitutionPlans", {
      matchId, playerOutId, playerInId, sequence: 1, targetMinute: 25, status: "pending",
      note: "Testnotitie", createdAt: 1, updatedAt: 1,
    });
    return { teamId, coachId, coachAccessId, matchId, playerOutId, playerInId };
  });
  const actor = (name: string, claims: Parameters<typeof t.withIdentity>[0] = { emailVerified: true }) =>
    t.withIdentity({ subject: `fixture-${name}`, email: `${name}@example.test`, ...claims });
  return { t, ids, actor };
}

describe("staff presentation access", () => {
  it("keeps established team and private match projections for the linked verified coach", async () => {
    const { ids, actor } = await fixture();
    const coach = actor("coach", { email: "COACH@EXAMPLE.TEST", email_verified: true });
    expect(await coach.query(getTeamPresentation, ownTeam)).toMatchObject({
      teamId: ids.teamId, teamName: "Testteam", liveMatch: { matchId: ids.matchId, showLineup: false },
    });
    expect(await coach.query(getMatchPresentation, { publicCode: " test01 " })).toMatchObject({
      matchId: ids.matchId, showLineup: false, customFormation: { name: "Testformatie" },
      players: expect.arrayContaining([
        expect.objectContaining({ playerId: ids.playerOutId, displayName: "Ari", isKeeper: true }),
        expect.objectContaining({ playerId: ids.playerInId, displayName: "Bo", injured: true }),
      ]),
      substitutionPlans: [expect.objectContaining({ targetMinute: 25, note: "Testnotitie" })],
    });
  });

  it("gives uniform null to unverified, unauthenticated, non-staff and out-of-scope actors", async () => {
    const { t, actor } = await fixture();
    const callers = [
      t,
      actor("coach", {}),
      actor("coach", { emailVerified: false }),
      actor("admin", { emailVerified: false, email_verified: "true" }),
      actor("admin", { email: undefined, verifiedEmail: "admin@example.test", emailVerified: true }),
      actor("referee"),
      actor("unknown"),
      actor("other-coach"),
    ];
    for (const caller of callers) {
      expect(await caller.query(getTeamPresentation, ownTeam)).toBeNull();
      expect(await caller.query(getMatchPresentation, ownMatch)).toBeNull();
    }
    const coach = actor("coach");
    expect(await coach.query(getTeamPresentation, otherTeam)).toBeNull();
    expect(await coach.query(getMatchPresentation, otherMatch)).toBeNull();
    expect(await coach.query(getTeamPresentation, { teamSlug: "unknown" })).toBeNull();
    expect(await coach.query(getMatchPresentation, { publicCode: "UNKNOWN" })).toBeNull();
  });

  it("honors revocation, team removal and a changed coach e-mail despite stored credentials", async () => {
    const { t, ids, actor } = await fixture();
    const coach = actor("coach");
    await t.run(({ db }) => db.patch(ids.coachAccessId, { active: false }));
    expect(await coach.query(getTeamPresentation, ownTeam)).toBeNull();
    expect(await coach.query(getMatchPresentation, ownMatch)).toBeNull();

    await t.run(async ({ db }) => {
      await db.patch(ids.coachAccessId, { active: true });
      await db.patch(ids.coachId, { teamIds: [] });
    });
    expect(await coach.query(getTeamPresentation, ownTeam)).toBeNull();
    expect(await coach.query(getMatchPresentation, ownMatch)).toBeNull();

    await t.run(({ db }) => db.patch(ids.coachId, { teamIds: [ids.teamId], email: "moved-coach@example.test" }));
    expect(await coach.query(getTeamPresentation, ownTeam)).toBeNull();
    expect(await coach.query(getMatchPresentation, ownMatch)).toBeNull();
    expect(await actor("moved-coach").query(getMatchPresentation, ownMatch)).not.toBeNull();
  });

  it("preserves global verified Admin access and the separate public player deck", async () => {
    const { t, actor } = await fixture();
    const admin = actor("admin");
    expect(await admin.query(getTeamPresentation, otherTeam)).toMatchObject({ teamName: "Ander team" });
    expect(await admin.query(getMatchPresentation, otherMatch)).toMatchObject({ publicCode: "TEST02" });
    expect(await admin.query(getMatchPresentation, ownMatch)).toMatchObject({
      substitutionPlans: [expect.objectContaining({ note: "Testnotitie" })],
    });
    expect(await t.query(getTeamDeckPublic, ownTeam)).toEqual(expect.arrayContaining([
      expect.objectContaining({ displayName: "Ari", photoUrl: null, cardProfile: null }),
    ]));
  });
});
