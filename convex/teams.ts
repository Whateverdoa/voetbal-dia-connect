import { query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { applyGoalEnrichments } from "./lib/matchEventProjection";
import { compareSeasonHistory } from "./lib/matchHistoryOrder";
import { redactPlayerForPublic } from "./lib/privacyFilter";
import { isSandboxTeamSlug } from "./lib/sandboxTeam";
import { isActiveSeasonMatch } from "./lib/season";

// Get team by slug (public query)
export const getBySlug = query({
  args: { teamSlug: v.string() },
  handler: async (ctx, args) => {
    const team = await ctx.db
      .query("teams")
      .withIndex("by_slug_only", (q) => q.eq("slug", args.teamSlug.toLowerCase()))
      .first();

    if (!team) return null;

    const club = await ctx.db.get(team.clubId);

    return {
      id: team._id,
      name: team.name,
      slug: team.slug,
      clubId: team.clubId,
      clubName: club?.name ?? "Club",
      clubSlug: club?.slug ?? "club",
    };
  },
});

/** Public team directory for the parent-facing team lookup. */
export const listPublicTeams = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("teams"),
      name: v.string(),
      slug: v.string(),
      clubName: v.string(),
      logoUrl: v.union(v.string(), v.null()),
      hasStanding: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const teams = await ctx.db.query("teams").collect();
    const clubs = new Map<Id<"clubs">, string>();

    const standingSlugs = new Set(
      (await ctx.db.query("standings").collect()).map((doc) => doc.teamSlug)
    );

    const enriched = await Promise.all(
      teams
        .filter((team) => !isSandboxTeamSlug(team.slug))
        .map(async (team) => {
        if (!clubs.has(team.clubId)) {
          const club = await ctx.db.get(team.clubId);
          clubs.set(team.clubId, club?.name ?? "Club");
        }
        return {
          id: team._id,
          name: team.name,
          slug: team.slug,
          clubName: clubs.get(team.clubId) ?? "Club",
          logoUrl: team.logoUrl ?? null,
          hasStanding: standingSlugs.has(team.slug),
        };
      })
    );

    return enriched.sort((a, b) =>
      a.name.localeCompare(b.name, "nl", { numeric: true })
    );
  },
});

async function publicHistoryPlayerName(ctx: QueryCtx, playerId: Id<"players">) {
  const [player, consents] = await Promise.all([
    ctx.db.get(playerId),
    ctx.db
      .query("playerConsents")
      .withIndex("by_player_type", (q) =>
        q.eq("playerId", playerId).eq("consentType", "public_display")
      )
      .collect(),
  ]);
  if (!player?.name.trim() || consents.some((consent) => consent.status === "revoked")) {
    return null;
  }
  return redactPlayerForPublic(player, consents).displayName;
}

async function readRecordedGoals(ctx: QueryCtx, matchId: Id<"matches">) {
  const [goals, goalEnrichments] = await Promise.all([
    ctx.db.query("matchEvents").withIndex("by_match_type", (q) =>
      q.eq("matchId", matchId).eq("type", "goal")
    ).collect(),
    ctx.db.query("matchEvents").withIndex("by_match_type", (q) =>
      q.eq("matchId", matchId).eq("type", "goal_enrichment")
    ).collect(),
  ]);
  // The separate assist event is a timeline record for the same goal.
  return applyGoalEnrichments([...goals, ...goalEnrichments]).filter((event) => event.type === "goal");
}

// Finished matches for one season, first kickoff of the season first.
export const getMatchHistory = query({
  args: {
    teamId: v.id("teams"),
    seasonKey: v.optional(v.string()),
  },
  returns: v.array(v.object({
    id: v.id("matches"),
    opponent: v.string(),
    isHome: v.boolean(),
    homeScore: v.number(),
    awayScore: v.number(),
    scheduledAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    scorers: v.array(v.string()),
    playingTime: v.array(v.object({
      matchPlayerId: v.id("matchPlayers"),
      playerId: v.id("players"),
      playerName: v.string(),
      minutesPlayed: v.number(),
    })),
    goalEvents: v.array(v.object({
      eventId: v.id("matchEvents"),
      playerId: v.union(v.id("players"), v.null()),
      relatedPlayerId: v.union(v.id("players"), v.null()),
      playerName: v.union(v.string(), v.null()),
      relatedPlayerName: v.union(v.string(), v.null()),
      quarter: v.number(),
      displayMinute: v.union(v.number(), v.null()),
      isOpponentGoal: v.boolean(),
      isOwnGoal: v.boolean(),
      timestamp: v.number(),
    })),
  })),
  handler: async (ctx, args) => {
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_team", (q) => q.eq("teamId", args.teamId))
      .collect();

    const finishedMatches = matches.filter((m) => {
      if (m.status !== "finished") return false;
      if (!args.seasonKey) return true;
      return isActiveSeasonMatch(m, args.seasonKey);
    });

    const publicNames = new Map<Id<"players">, Promise<string | null>>();
    function lookupPublicName(playerId: Id<"players">) {
      const cached = publicNames.get(playerId);
      if (cached) return cached;

      const name = publicHistoryPlayerName(ctx, playerId);
      publicNames.set(playerId, name);
      return name;
    }

    const enrichedMatches = await Promise.all(
      finishedMatches.map(async (match) => {
        const [events, matchPlayers] = await Promise.all([
          readRecordedGoals(ctx, match._id),
          ctx.db.query("matchPlayers").withIndex("by_match", (q) =>
            q.eq("matchId", match._id)
          ).collect(),
        ]);

        const goalEvents = await Promise.all(events.map(async (event) => {
          const [playerName, relatedPlayerName] = await Promise.all([
            event.playerId ? lookupPublicName(event.playerId) : null,
            event.relatedPlayerId ? lookupPublicName(event.relatedPlayerId) : null,
          ]);
          return {
            eventId: event._id,
            playerId: playerName ? event.playerId ?? null : null,
            relatedPlayerId: relatedPlayerName ? event.relatedPlayerId ?? null : null,
            playerName,
            relatedPlayerName,
            quarter: event.quarter,
            displayMinute: event.displayMinute ?? null,
            isOpponentGoal: event.isOpponentGoal ?? false,
            isOwnGoal: event.isOwnGoal ?? false,
            timestamp: event.timestamp,
          };
        }));

        const scorerCounts = new Map<Id<"players">, { name: string; count: number }>();
        for (const event of goalEvents) {
          if (event.isOpponentGoal || event.isOwnGoal || !event.playerId || !event.playerName) continue;

          const previous = scorerCounts.get(event.playerId);
          if (previous) previous.count++;
          else scorerCounts.set(event.playerId, { name: event.playerName, count: 1 });
        }
        const scorers = Array.from(scorerCounts.values(), ({ name, count }) =>
          count > 1 ? `${name} (${count}x)` : name
        );

        const rosterTimes = await Promise.all(matchPlayers.map(async (matchPlayer) => {
          const playerName = await lookupPublicName(matchPlayer.playerId);
          return playerName === null ? null : {
            matchPlayerId: matchPlayer._id,
            playerId: matchPlayer.playerId,
            playerName,
            minutesPlayed: Math.round((matchPlayer.minutesPlayed ?? 0) * 10) / 10,
          };
        }));
        const playingTime = rosterTimes
          .filter((row) => row !== null)
          .sort((a, b) => b.minutesPlayed - a.minutesPlayed);

        return {
          id: match._id,
          opponent: match.opponent,
          isHome: match.isHome,
          homeScore: match.homeScore,
          awayScore: match.awayScore,
          scheduledAt: match.scheduledAt,
          finishedAt: match.finishedAt,
          scorers,
          playingTime,
          goalEvents: goalEvents.sort((a, b) => a.timestamp - b.timestamp),
        };
      })
    );

    return enrichedMatches.sort(compareSeasonHistory);
  },
});

// Get season stats for a team
export const getSeasonStats = query({
  args: {
    teamId: v.id("teams"),
    seasonKey: v.optional(v.string()),
  },
  returns: v.object({
    matchesPlayed: v.number(),
    wins: v.number(),
    draws: v.number(),
    losses: v.number(),
    goalsFor: v.number(),
    goalsAgainst: v.number(),
    topScorers: v.array(v.object({
      playerId: v.id("players"),
      name: v.string(),
      goals: v.number(),
    })),
  }),
  handler: async (ctx, args) => {
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_team", (q) => q.eq("teamId", args.teamId))
      .collect();

    const finishedMatches = matches.filter((m) => {
      if (m.status !== "finished") return false;
      if (!args.seasonKey) return true;
      return isActiveSeasonMatch(m, args.seasonKey);
    });

    // Calculate record
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;

    for (const match of finishedMatches) {
      // Calculate our score vs opponent score based on home/away
      const ourScore = match.isHome ? match.homeScore : match.awayScore;
      const theirScore = match.isHome ? match.awayScore : match.homeScore;

      goalsFor += ourScore;
      goalsAgainst += theirScore;

      if (ourScore > theirScore) {
        wins++;
      } else if (ourScore < theirScore) {
        losses++;
      } else {
        draws++;
      }
    }

    const recordedGoals = await Promise.all(finishedMatches.map((match) => readRecordedGoals(ctx, match._id)));

    const goalCounts = new Map<Id<"players">, number>();
    for (const events of recordedGoals) {
      for (const event of events) {
        if (event.isOpponentGoal || event.isOwnGoal || !event.playerId) continue;
        goalCounts.set(event.playerId, (goalCounts.get(event.playerId) ?? 0) + 1);
      }
    }

    const rankedScorers = Array.from(goalCounts).sort((a, b) => b[1] - a[1]);
    const namedScorers = await Promise.all(rankedScorers.map(async ([playerId, goals]) => {
      const name = await publicHistoryPlayerName(ctx, playerId);
      return name === null ? null : { playerId, name, goals };
    }));
    const topScorers = namedScorers.filter((row) => row !== null);

    return {
      matchesPlayed: finishedMatches.length,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      topScorers,
    };
  },
});
