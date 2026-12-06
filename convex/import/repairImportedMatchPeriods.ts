import { paginationOptsValidator } from "convex/server";
import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "../_generated/server";
import { DEFAULT_REGULATION_MINUTES } from "../lib/matchTiming";
import { isSandboxTeamSlug } from "../lib/sandboxTeam";
import { extractDiaMatch } from "./diaTeamNormalize";
import { resolveImportedMatchPeriods } from "./importedMatchPeriods";

const MAX_BATCH_SIZE = 25;
const MAX_DATE_FIXTURES = 100;
const MAX_TEAM_MATCHES = 200;
const MAX_ROSTER_ROWS = 100;
const ORIGINAL_IMPORT_LENGTH_MS = 60 * 60 * 1000;

const verdictValidator = v.union(
  v.literal("eligible"),
  v.literal("repaired"),
  v.literal("missing_match"),
  v.literal("not_four_periods"),
  v.literal("cancelled"),
  v.literal("clock_or_history"),
  v.literal("substitution_plan"),
  v.literal("unconfirmed_fixture"),
  v.literal("four_period_format"),
  v.literal("unconfirmed_format"),
  v.literal("invalid_duration"),
);
const outcomeValidator = v.object({
  matchId: v.id("matches"),
  verdict: verdictValidator,
});

type Verdict = Infer<typeof verdictValidator>;
type Match = Doc<"matches">;
type Fixture = Doc<"wedstrijden">;

function opponentKey(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function fixtureMatches(fixture: Fixture, match: Match, teamSlug: string) {
  const parsed = extractDiaMatch(fixture.thuisteam, fixture.uitteam);
  return parsed?.teamSlug === teamSlug &&
    parsed.isHome === match.isHome &&
    opponentKey(parsed.opponent) === opponentKey(match.opponent);
}

async function findImportedFixture(db: QueryCtx["db"], match: Match, teamSlug: string) {
  if (match.sportlinkWedstrijdcode) {
    const code = match.sportlinkWedstrijdcode;
    const [fixtures, matches] = await Promise.all([
      db.query("wedstrijden").withIndex("by_sportlink_code", q => q.eq("sportlink_wedstrijdcode", code)).take(2),
      db.query("matches").withIndex("by_sportlink_code", q => q.eq("sportlinkWedstrijdcode", code)).take(2),
    ]);
    return fixtures.length === 1 && matches.length === 1 && fixtureMatches(fixtures[0], match, teamSlug)
      ? fixtures[0]
      : undefined;
  }

  const kickoff = match.scheduledAt;
  if (kickoff === undefined || !Number.isFinite(kickoff)) return;
  const [fixtures, matches] = await Promise.all([
    db.query("wedstrijden").withIndex("by_datum", q => q.eq("datum_ms", kickoff)).take(MAX_DATE_FIXTURES + 1),
    db.query("matches").withIndex("by_team", q => q.eq("teamId", match.teamId)).take(MAX_TEAM_MATCHES + 1),
  ]);
  if (fixtures.length > MAX_DATE_FIXTURES || matches.length > MAX_TEAM_MATCHES) return;

  // Require a one-to-one link for old VoetbalAssist rows without a source code.
  const matchingFixtures = fixtures.filter(fixture => fixtureMatches(fixture, match, teamSlug));
  const matchingMatches = matches.filter(other => other.scheduledAt === kickoff &&
    other.isHome === match.isHome && opponentKey(other.opponent) === opponentKey(match.opponent));
  if (matchingFixtures.length === 1 && matchingMatches.length === 1 && !matchingFixtures[0].sportlink_wedstrijdcode) {
    return matchingFixtures[0];
  }
}

function hasClockState(match: Match) {
  return match.quarterStartedAt !== undefined ||
    match.pausedAt !== undefined ||
    match.accumulatedPauseTime !== undefined ||
    match.bankedOverrunSeconds !== undefined ||
    match.frozenClockMs !== undefined ||
    match.activeStoppageStartedAt !== undefined ||
    match.halftimeStartedAt !== undefined ||
    match.scheduledBreakEndAt !== undefined ||
    // The independently deployed official clock can store its own state.
    ("refereePolicy" in match && match.refereePolicy != null) ||
    ("officialPolicyVersion" in match && match.officialPolicyVersion != null);
}

function matchesImportedResult(match: Match, fixture: Fixture) {
  return fixture.status === "gespeeld" &&
    match.currentQuarter === 4 &&
    match.homeScore === fixture.thuis_goals &&
    match.awayScore === fixture.uit_goals &&
    match.scoreDiscrepancyAt === undefined &&
    match.scheduledAt === fixture.datum_ms && (
      (match.startedAt === undefined && match.finishedAt === undefined) ||
      (match.startedAt === fixture.datum_ms && match.finishedAt === fixture.datum_ms + ORIGINAL_IMPORT_LENGTH_MS)
    );
}

async function getVerdict(db: QueryCtx["db"], match: Match): Promise<Verdict> {
  if (match.quarterCount !== 4) return "not_four_periods";
  if (match.cancelledAt !== undefined) return "cancelled";
  if (match.status === "live" || match.status === "halftime" || hasClockState(match)) return "clock_or_history";
  if (match.status !== "finished" && (
    match.currentQuarter !== 1 || match.startedAt !== undefined || match.finishedAt !== undefined ||
    match.homeScore !== 0 || match.awayScore !== 0
  )) return "clock_or_history";

  const regulationMinutes = match.regulationDurationMinutes ?? DEFAULT_REGULATION_MINUTES;
  if (!Number.isFinite(regulationMinutes) || regulationMinutes < 30 || regulationMinutes > 120 || regulationMinutes % 2 !== 0) {
    return "invalid_duration";
  }

  const team = await db.get(match.teamId);
  if (!team || isSandboxTeamSlug(team.slug)) return "unconfirmed_fixture";
  if ((await db.get(team.clubId))?.slug !== "dia") return "unconfirmed_fixture";
  const fixture = await findImportedFixture(db, match, team.slug);
  if (!fixture) return "unconfirmed_fixture";
  if (fixture.status === "afgelast") return "cancelled";
  if (match.status === "finished" ? !matchesImportedResult(match, fixture) : fixture.status !== "gepland") {
    return "unconfirmed_fixture";
  }
  const expectedPeriods = resolveImportedMatchPeriods({
    teamSlug: team.slug,
    teamName: team.name,
    competition: fixture.categorie,
    matchType: fixture.type,
  });
  if (expectedPeriods === 4) return "four_period_format";
  if (expectedPeriods !== 2) return "unconfirmed_format";

  if (match.formationId?.startsWith("8v8_") || (match.customFormationTemplateId &&
    (await db.get(match.customFormationTemplateId))?.kind !== "11v11")) return "unconfirmed_format";

  const [event, stoppage, dedupe, plan, roster] = await Promise.all([
    db.query("matchEvents").withIndex("by_match", q => q.eq("matchId", match._id)).first(),
    db.query("matchStoppages").withIndex("by_match", q => q.eq("matchId", match._id)).first(),
    db.query("matchCommandDedupes").withIndex("by_match_command_correlation", q => q.eq("matchId", match._id)).first(),
    db.query("substitutionPlans").withIndex("by_match", q => q.eq("matchId", match._id)).first(),
    db.query("matchPlayers").withIndex("by_match", q => q.eq("matchId", match._id)).take(MAX_ROSTER_ROWS + 1),
  ]);
  if (event || stoppage || dedupe || roster.length > MAX_ROSTER_ROWS || roster.some(player =>
    player.lastSubbedInAt !== undefined || (player.minutesPlayed !== undefined && player.minutesPlayed !== 0)
  )) return "clock_or_history";
  if (plan) return "substitution_plan";
  return "eligible";
}

/** Review the listed IDs before passing eligible rows to apply. */
export const preview = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  returns: v.object({
    page: v.array(outcomeValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async ({ db }, { paginationOpts: { cursor, numItems } }) => {
    if (!Number.isInteger(numItems) || numItems < 1 || numItems > MAX_BATCH_SIZE) {
      throw new Error(`Kies 1 tot en met ${MAX_BATCH_SIZE} wedstrijden per controlepagina`);
    }
    const { page, isDone, continueCursor } = await db.query("matches")
      .withIndex("by_creation_time")
      .paginate({ cursor, numItems });
    return {
      page: await Promise.all(page.map(async match => ({ matchId: match._id, verdict: await getVerdict(db, match) }))),
      isDone,
      continueCursor,
    };
  },
});

/** Recheck the reviewed IDs inside the same transaction that applies the repair. */
export const apply = internalMutation({
  args: { matchIds: v.array(v.id("matches")) },
  returns: v.object({ repaired: v.number(), results: v.array(outcomeValidator) }),
  handler: async ({ db }, { matchIds }) => {
    if (matchIds.length === 0 || matchIds.length > MAX_BATCH_SIZE) {
      throw new Error(`Geef 1 tot en met ${MAX_BATCH_SIZE} beoordeelde wedstrijd-ID's op`);
    }
    const results = await Promise.all([...new Set(matchIds)].map(async matchId => {
      const match = await db.get(matchId);
      if (!match) return { matchId, verdict: "missing_match" as const };
      const verdict = await getVerdict(db, match);
      if (verdict !== "eligible") return { matchId, verdict };

      await db.patch(matchId, { quarterCount: 2, ...(match.status === "finished" ? { currentQuarter: 2 } : {}) });
      return { matchId, verdict: "repaired" as const };
    }));
    return { repaired: results.filter(result => result.verdict === "repaired").length, results };
  },
});
