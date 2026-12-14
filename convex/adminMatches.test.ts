// @vitest-environment node
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = {
  "./admin.ts": () => import("./admin"),
  "./adminMatches.ts": () => import("./adminMatches"),
  "./refereeNotifications.ts": () => import("./refereeNotifications"),
  "./_generated/server.ts": () => import("./_generated/server"),
};
const kickoff = Date.UTC(2026, 11, 18, 23, 30, 37, 921);

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async ({ db }) => {
    const clubId = await db.insert("clubs", { name: "Club", slug: "club", createdAt: 1 });
    const teamId = await db.insert("teams", { name: "Team", slug: "team", clubId, createdAt: 1 });
    const refereeId = await db.insert("referees", { name: "Proefscheidsrechter", active: true, createdAt: 1 });
    await db.insert("userAccess", {
      email: "admin@example.test", roles: ["admin"], active: true, source: "admin_manual",
      createdAt: 1, updatedAt: 1, lastSyncedAt: 1,
    });
    const matchId = await db.insert("matches", {
      teamId, publicCode: "REF123", opponent: "Proefclub", status: "scheduled", isHome: true,
      scheduledAt: kickoff, currentQuarter: 1, quarterCount: 2, homeScore: 0, awayScore: 0,
      showLineup: false, createdAt: 1,
    });
    const declarationId = await db.insert("refereeAvailability", { refereeId, date: "2026-12-19", status: "unavailable" });
    return { matchId, refereeId, declarationId };
  });
  const admin = t.withIdentity({ subject: "admin", email: "admin@example.test", emailVerified: true });
  const read = () => t.run(async ({ db }) => ({
    match: await db.get(ids.matchId),
    notifications: await db.query("refereeNotifications")
      .withIndex("by_referee_created", (q) => q.eq("refereeId", ids.refereeId)).take(2),
  }));
  return { t, admin, read, ...ids };
}

describe("admin referee assignment availability", () => {
  it("blocks an unavailable referee on the Dutch playday on both entry points without partial edits", async () => {
    const { admin, t, read, matchId, refereeId } = await fixture();
    const args = { matchId, refereeId, opponent: "Andere club" };
    const before = await read();
    await expect(t.mutation(api.admin.updateMatch, args)).rejects.toThrow();
    await expect(admin.mutation(api.admin.updateMatch, args)).rejects.toThrow("verhinderd");
    await expect(admin.mutation(api.adminMatches.updateMatch, args)).rejects.toThrow("verhinderd");
    expect(await read()).toEqual(before);
  });

  it("rejects a stale kickoff and preserves seconds when an available referee is assigned", async () => {
    vi.useFakeTimers();
    try {
      const { admin, t, read, matchId, refereeId, declarationId } = await fixture();
      await t.run(({ db }) => db.patch(declarationId, { status: "available" }));
      const args = { matchId, refereeId };
      await expect(admin.mutation(api.admin.updateMatch, {
        ...args, expectedRefereeScheduledAt: kickoff - 60_000,
      })).rejects.toThrow("aftrap is inmiddels gewijzigd");
      expect((await read()).match?.refereeId).toBeUndefined();
      await admin.mutation(api.admin.updateMatch, { ...args, expectedRefereeScheduledAt: kickoff });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      const { match, notifications } = await read();
      expect(match).toMatchObject({ refereeId, scheduledAt: kickoff });
      expect(notifications).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
