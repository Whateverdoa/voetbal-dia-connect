"use client";

import { TrendingUp } from "lucide-react";
import { useId } from "react";
import { publicGoalContributions, type GoalContribution } from "@/lib/publicGoalContributions";
import type { HistoryMatch } from "./HistoryMatchCard";
import { StatCard } from "./StatCard";

type SeasonMatch = Pick<HistoryMatch, "isHome" | "homeScore" | "awayScore" | "goalEvents">;

function summarizeSeason(matches: readonly SeasonMatch[]) {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;

  for (const match of matches) {
    const scored = match.isHome ? match.homeScore : match.awayScore;
    const conceded = match.isHome ? match.awayScore : match.homeScore;
    goalsFor += scored;
    goalsAgainst += conceded;
    if (scored > conceded) wins++;
    else if (scored === conceded) draws++;
    else losses++;
  }

  return { wins, draws, losses, goalsFor, goalsAgainst };
}

export function SeasonSummary({ matches }: { matches: readonly SeasonMatch[] | undefined }) {
  if (!matches) {
    return (
      <div className="bg-white rounded-xl p-6 shadow-sm animate-pulse">
        <div className="h-6 bg-gray-200 rounded w-1/3 mb-4" />
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-gray-100 rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="bg-white rounded-xl p-6 shadow-sm text-center text-gray-500">
        <p>Nog geen wedstrijden gespeeld dit seizoen</p>
      </div>
    );
  }

  const stats = summarizeSeason(matches);
  const { scorers, assists } = publicGoalContributions(matches.flatMap((match) => match.goalEvents));

  return (
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="bg-dia-green-light px-4 py-3">
        <h2 className="text-white font-semibold flex items-center gap-2">
          <TrendingUp className="w-5 h-5" />
          Seizoen Overzicht
        </h2>
      </div>

      <div className="p-4 space-y-4">
        {/* Record */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <StatCard
            label="Gespeeld"
            value={matches.length}
            color="gray"
          />
          <StatCard
            label="Gewonnen"
            value={stats.wins}
            color="green"
          />
          <StatCard
            label="Gelijk"
            value={stats.draws}
            color="gray"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 text-center">
          <StatCard
            label="Verloren"
            value={stats.losses}
            color="red"
          />
          <StatCard
            label="Doelsaldo"
            value={`${stats.goalsFor} - ${stats.goalsAgainst}`}
            color="blue"
            subtitle={`${stats.goalsFor > stats.goalsAgainst ? "+" : ""}${stats.goalsFor - stats.goalsAgainst}`}
          />
        </div>

        <ContributionList
          title="Doelpuntenmakers"
          players={scorers}
          singular="doelpunt"
          plural="doelpunten"
          emptyMessage="Geen doelpuntenmakers beschikbaar."
        />
        <ContributionList
          title="Assists"
          players={assists}
          singular="assist"
          plural="assists"
          emptyMessage="Geen assists beschikbaar."
        />
      </div>
    </section>
  );
}

interface ContributionListProps {
  title: string;
  players: readonly GoalContribution[];
  singular: string;
  plural: string;
  emptyMessage: string;
}

function ContributionList({ title, players, singular, plural, emptyMessage }: ContributionListProps) {
  const headingId = useId();
  const ranked = [...players].sort(
    (a, b) => b.count - a.count || a.firstName.localeCompare(b.firstName, "nl")
  );

  return (
    <section aria-labelledby={headingId} className="pt-3 border-t border-gray-100">
      <h3 id={headingId} className="mb-2 text-sm font-medium text-gray-700">
        {title}
      </h3>
      {ranked.length === 0 ? (
        <p className="text-sm text-gray-500">{emptyMessage}</p>
      ) : (
        <ul role="list" className="divide-y divide-gray-100">
          {ranked.map(({ playerId, firstName, count }) => (
            <li key={playerId} className="flex items-baseline justify-between gap-3 py-1 text-sm">
              <span>{firstName}</span>
              <span className="shrink-0 font-semibold tabular-nums">
                {count} {count === 1 ? singular : plural}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
