"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import {
  LiveConnectionIndicator,
  GoalCelebration,
  ScoreWithAnimation,
  QuarterProgress,
  ShareButton,
  SoundToggle,
  useGoalNotification,
} from "./index";
import { MatchClock, formatElapsed } from "@/components/match/MatchClock";
import { LineupSection } from "./LineupSection";
import { LivePitchSection } from "./LivePitchSection";
import { GoalsSection } from "./GoalsSection";
import { TimelineSection } from "./TimelineSection";
import { TeamLinksSection } from "./TeamLinksSection";
import type { MatchData, MatchEvent, LineupPlayer } from "./types";
import { hasRole, parseRolesFromMetadata } from "@/lib/auth/roles";
import { PublicRefereeLabel } from "@/components/PublicRefereeLabel";
import { TeamLogo } from "@/components/TeamLogo";
import { resolveLogoUrl } from "@/lib/logos";
import { formatMatchDateNl, formatMatchTimeNl } from "@/lib/dateUtils";

interface LiveMatchProps {
  match: MatchData;
  code: string;
  isConnected: boolean;
}

export function LiveMatch({ match, code, isConnected }: LiveMatchProps) {
  const { user } = useUser();
  const roles = parseRolesFromMetadata(user?.publicMetadata);
  const canCoach = hasRole(roles, "coach");
  const canReferee = hasRole(roles, "referee");
  const canAdmin = hasRole(roles, "admin");
  const isCancelled = match.cancelledAt != null;
  const isLive = !isCancelled && match.status === "live";
  const hasInterruption = isLive && match.activeStoppageStartedAt != null;
  const isHalftime = !isCancelled && match.status === "halftime";
  const isFinished = match.status === "finished";
  const isScheduled = !isCancelled && (match.status === "scheduled" || match.status === "lineup");
  const hasStoppageAdvice =
    !isCancelled && !isFinished && (match.stoppageAdvisoryMs ?? 0) > 0;

  // Track previous scores for goal animation
  const prevScoresRef = useRef({ home: match.homeScore, away: match.awayScore });
  const [showGoalCelebration, setShowGoalCelebration] = useState(false);
  const [isOurGoal, setIsOurGoal] = useState(true);
  const { notify } = useGoalNotification();

  // Detect score changes
  useEffect(() => {
    const prev = prevScoresRef.current;
    const homeScored = match.homeScore > prev.home;
    const awayScored = match.awayScore > prev.away;

    if (!isCancelled && (homeScored || awayScored)) {
      // Determine if it's "our" goal (DIA team)
      const ourGoal = match.isHome ? homeScored : awayScored;
      setIsOurGoal(ourGoal);
      setShowGoalCelebration(true);
      notify();
    }

    prevScoresRef.current = { home: match.homeScore, away: match.awayScore };
  }, [match.homeScore, match.awayScore, match.isHome, isCancelled, notify]);

  const handleGoalCelebrationComplete = useCallback(() => {
    setShowGoalCelebration(false);
  }, []);

  // Public query already strips coach-only events; keep full cumulative timeline.
  const publicEvents: MatchEvent[] = match.events;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Goal celebration overlay */}
      <GoalCelebration
        show={!isCancelled && showGoalCelebration}
        isOurGoal={isOurGoal}
        onComplete={handleGoalCelebrationComplete}
      />

      {/* Scoreboard header */}
      <header
        className={`p-6 text-white ${
          isLive
            ? "bg-gradient-to-b from-[#237A48] to-[#14532D]"
            : isHalftime
            ? "bg-gradient-to-b from-[#B84A0D] to-[#963607]"
            : isFinished || isCancelled
            ? "bg-gradient-to-b from-[#64746D] to-[#47554E]"
            : "bg-gradient-to-b from-[#365B80] to-[#28445F]"
        }`}
      >
        <div className="max-w-lg mx-auto">
          {/* Status and quarter progress */}
          <div className="flex flex-col items-center gap-3 mb-4">
            <div className="flex items-center gap-2">
              {isCancelled && (
                <span className="rounded-full bg-black/30 px-3 py-1 text-sm font-medium">Afgelast</span>
              )}
              {isLive && (
                <span className="flex items-center gap-2 bg-black/30 px-3 py-1 rounded-full text-sm font-medium">
                  <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                  LIVE
                  <MatchClock
                    currentQuarter={match.currentQuarter}
                    quarterCount={match.quarterCount}
                    regulationDurationMinutes={match.regulationDurationMinutes ?? 60}
                    quarterStartedAt={match.quarterStartedAt}
                    pausedAt={match.pausedAt}
                    accumulatedPauseTime={match.accumulatedPauseTime}
                    frozenClockMs={match.frozenClockMs}
                    status={match.status}
                  />
                </span>
              )}
              {isHalftime && (
                <span className="flex items-center gap-2 bg-black/30 px-3 py-1 rounded-full text-sm font-medium">
                  RUST
                  <MatchClock
                    currentQuarter={match.currentQuarter}
                    quarterCount={match.quarterCount}
                    regulationDurationMinutes={match.regulationDurationMinutes ?? 60}
                    quarterStartedAt={match.quarterStartedAt}
                    frozenClockMs={match.frozenClockMs}
                    status={match.status}
                  />
                </span>
              )}
              {!isCancelled && isFinished && (
                <span className="flex items-center gap-2 bg-black/30 px-3 py-1 rounded-full text-sm font-medium">
                  AFGELOPEN
                  <MatchClock
                    currentQuarter={match.currentQuarter}
                    quarterCount={match.quarterCount}
                    regulationDurationMinutes={match.regulationDurationMinutes ?? 60}
                    quarterStartedAt={match.quarterStartedAt}
                    frozenClockMs={match.frozenClockMs}
                    status={match.status}
                  />
                </span>
              )}
              {hasInterruption && (
                <span className="bg-yellow-500/30 px-3 py-1 rounded-full text-sm font-medium">
                  ONDERBREKING
                </span>
              )}
              {hasStoppageAdvice && (
                <span className="bg-white/20 px-3 py-1 rounded-full text-sm font-medium tabular-nums">
                  +{formatElapsed(match.stoppageAdvisoryMs ?? 0)}
                </span>
              )}
              {isScheduled && (
                <span className="bg-black/30 px-3 py-1 rounded-full text-sm font-medium">
                  NOG NIET BEGONNEN
                </span>
              )}
            </div>

            {match.scheduledAt != null && (
              <p className="text-sm text-white/90 text-center tabular-nums">
                <time dateTime={new Date(match.scheduledAt).toISOString()}>
                  {formatMatchDateNl(match.scheduledAt)} ·{" "}
                  {formatMatchTimeNl(match.scheduledAt)}
                </time>
              </p>
            )}
            {match.isHome && match.venueField ? (
              <p className="text-sm text-white/85 text-center">{match.venueField}</p>
            ) : null}

            {/* Quarter progress indicator */}
            {!isCancelled && !isScheduled && (
              <QuarterProgress
                currentQuarter={match.currentQuarter}
                quarterCount={match.quarterCount}
                status={match.status}
              />
            )}
          </div>

          {/* Teams and score */}
          <div className="flex items-center justify-between">
            <div className="text-center flex-1 flex flex-col items-center gap-1">
              <TeamLogo
                logoUrl={match.isHome
                  ? resolveLogoUrl(match.teamLogoUrl, match.clubLogoUrl)
                  : (match.opponentLogoUrl ?? null)}
                teamName={match.isHome ? match.teamName : match.opponent}
                size="lg"
                className="ring-2 ring-white/30"
              />
              <p className="text-lg font-bold">
                {match.isHome ? match.teamName : match.opponent}
              </p>
              <p className="text-sm opacity-75">Thuis</p>
            </div>

            <div className="px-6">
              {isCancelled && !isFinished ? (
                <span className="text-sm text-white/85">Geen uitslag</span>
              ) : (
                <ScoreWithAnimation
                  key={String(isCancelled)}
                  homeScore={match.homeScore}
                  awayScore={match.awayScore}
                  previousHomeScore={isCancelled ? undefined : prevScoresRef.current.home}
                  previousAwayScore={isCancelled ? undefined : prevScoresRef.current.away}
                />
              )}
            </div>

            <div className="text-center flex-1 flex flex-col items-center gap-1">
              <TeamLogo
                logoUrl={match.isHome
                  ? (match.opponentLogoUrl ?? null)
                  : resolveLogoUrl(match.teamLogoUrl, match.clubLogoUrl)}
                teamName={match.isHome ? match.opponent : match.teamName}
                size="lg"
                className="ring-2 ring-white/30"
              />
              <p className="text-lg font-bold">
                {match.isHome ? match.opponent : match.teamName}
              </p>
              <p className="text-sm opacity-75">Uit</p>
            </div>
          </div>

          {/* Club name and share button */}
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm opacity-75">{match.clubName}</p>
            <ShareButton
              code={code}
              teamName={match.teamName}
              opponent={match.opponent}
              isCancelled={isCancelled}
            />
          </div>

          {!isCancelled && (canCoach || canReferee) && (
            <nav aria-label="Wedstrijd bedienen" className="mt-3 flex flex-wrap gap-2">
              {canCoach && (
                <Link
                  href={`/coach/match/${match.id}`}
                  className="inline-flex min-h-11 items-center rounded-lg bg-white/15 px-3 text-sm font-medium hover:bg-white/25"
                >
                  Naar coachweergave
                </Link>
              )}
              {canReferee && (
                <Link
                  href={`/scheidsrechter/match/${match.id}?code=${encodeURIComponent(code)}`}
                  className="inline-flex min-h-11 items-center rounded-lg bg-white/15 px-3 text-sm font-medium hover:bg-white/25"
                >
                  Naar scheidsrechterweergave
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>

      <div className="max-w-lg mx-auto p-4 space-y-4">
        {/* Connection indicator and sound toggle */}
        {!isCancelled && (
          <div className="flex items-center justify-between">
            <LiveConnectionIndicator isConnected={isConnected} />
            <SoundToggle />
          </div>
        )}

        {!isCancelled && <PublicRefereeLabel match={match} className="block px-1 text-center text-xs text-gray-500" />}

        {/* Lineup section */}
        {(!isCancelled || isFinished) && match.showLineup && match.lineup && (
          <>
            {(match.status === "live" || match.status === "halftime" || match.status === "lineup") && (
              <LivePitchSection
                lineup={match.lineup.filter((p): p is LineupPlayer => p !== null)}
                formationId={match.formationId}
                teamName={match.teamName}
              />
            )}
            <LineupSection lineup={match.lineup.filter((p): p is LineupPlayer => p !== null)} teamName={match.teamName} />
          </>
        )}

        {/* Goals section */}
        {(!isCancelled || publicEvents.length > 0) && (
          <>
            <GoalsSection events={publicEvents} teamName={match.teamName} quarterCount={match.quarterCount} />
            <TimelineSection
              events={publicEvents}
              teamName={match.teamName}
              opponentName={match.opponent}
              isScheduled={isScheduled}
              quarterCount={match.quarterCount}
            />
          </>
        )}

        {match.teamSlug && (
          <TeamLinksSection
            teamSlug={match.teamSlug}
            teamName={match.teamName}
          />
        )}

        {/* Match code footer */}
        <div className="text-center text-sm text-gray-400 py-4 space-y-2">
          <p>
            Wedstrijd code: <span className="font-mono font-bold">{code}</span>
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link href="/" className="text-dia-black hover:underline">
              Andere wedstrijd
            </Link>
            <span className="text-gray-300">•</span>
            <Link href="/teams" className="text-dia-black hover:underline">
              Alle teams
            </Link>
          </div>
          {canAdmin && (
            <Link href="/admin" className="inline-flex min-h-11 items-center text-dia-black hover:underline">
              Naar admin
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
