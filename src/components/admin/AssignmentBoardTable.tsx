"use client";

import clsx from "clsx";
import { useId } from "react";
import { TeamLogo } from "@/components/TeamLogo";
import { isAssignmentOpen } from "@/lib/admin/assignmentBoard";
import { formatMatchTimeNl } from "@/lib/dateUtils";
import type { AssignmentBoardMatch } from "./types";

const statusBadges: Record<
  AssignmentBoardMatch["status"] | "cancelled",
  { label: string; className: string }
> = {
  scheduled: { label: "Gepland", className: "bg-slate-100 text-slate-700" },
  lineup: { label: "Opstelling", className: "bg-sky-100 text-sky-800" },
  live: { label: "Live", className: "bg-dia-green-light text-dia-black" },
  halftime: { label: "Rust", className: "bg-amber-100 text-amber-800" },
  finished: { label: "Afgelopen", className: "bg-slate-100 text-slate-700" },
  cancelled: { label: "Afgelast", className: "bg-red-100 text-red-800" },
};

function getMatchLabel(match: AssignmentBoardMatch) {
  return match.isHome
    ? `${match.teamName} vs ${match.opponent}`
    : `${match.teamName} @ ${match.opponent}`;
}

export function AssignmentBoardTable({
  matches,
  selectedMatchId,
  onSelect,
}: {
  matches: AssignmentBoardMatch[];
  selectedMatchId: AssignmentBoardMatch["_id"] | null;
  onSelect: (matchId: AssignmentBoardMatch["_id"]) => void;
}) {
  const listId = useId();

  if (matches.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
        Geen wedstrijden in deze selectie. Pas de filters aan of maak een nieuwe wedstrijd aan.
      </div>
    );
  }

  return (
    <ul aria-label="Wedstrijden" className="min-w-0 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {matches.map((match) => {
        const isSelected = match._id === selectedMatchId;
        const isAssigned = Boolean(match.refereeId || match.refereeName);
        const isOpen = isAssignmentOpen(match);
        const actionLabel = isOpen ? "Toewijzen" : "Open";
        const matchLabel = getMatchLabel(match);
        const isCancelled = match.cancelledAt !== undefined;
        const badge = statusBadges[isCancelled ? "cancelled" : match.status];
        const showScore = !isCancelled && (
          match.status === "live" || match.status === "halftime" || match.status === "finished"
        );
        const venue = [match.isHome ? "Thuis" : "Uit", match.venueField?.trim()].filter(Boolean).join(" · ");
        const kickoffId = `${listId}-kickoff-${match._id}`;
        const detailsId = `${listId}-details-${match._id}`;

        return (
          <li key={match._id} className="min-w-0">
            <button
              type="button"
              onClick={() => onSelect(match._id)}
              aria-label={`${actionLabel} ${matchLabel}`}
              aria-describedby={`${kickoffId} ${detailsId}`}
              aria-expanded={isSelected}
              aria-haspopup="dialog"
              className={clsx(
                "grid min-h-16 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-2.5 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-dia-green sm:gap-x-4 sm:px-4",
                isSelected && "bg-dia-green-light/70 hover:bg-dia-green-light/70",
              )}
            >
              <span className="grid min-w-0 gap-y-1 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-center md:gap-x-5">
                <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <span id={kickoffId} className="shrink-0 text-xs font-semibold tabular-nums text-slate-700 sm:text-sm">
                    {match.scheduledAt === undefined ? "Ongepland" : formatMatchTimeNl(match.scheduledAt)}
                  </span>
                  <span className="hidden shrink-0 sm:inline-flex">
                    <TeamLogo logoUrl={match.opponentLogoUrl} teamName={match.opponent} size="sm" />
                  </span>
                  <span className="min-w-0 wrap-anywhere text-sm font-semibold leading-snug text-slate-900">
                    {matchLabel}
                  </span>
                </span>

                <span id={detailsId} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-snug text-slate-600">
                  <span className="min-w-0 wrap-anywhere">{venue}</span>
                  <span className={clsx("rounded-md px-1.5 py-0.5 font-medium", badge.className)}>
                    {badge.label}
                  </span>
                  {showScore && (
                    <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">
                      {match.homeScore}–{match.awayScore}
                    </span>
                  )}
                  <span className={clsx("min-w-0 wrap-anywhere font-medium", isAssigned ? "text-slate-700" : "text-amber-800")}>
                    <span className="sr-only">Scheidsrechter </span>
                    {match.refereeName ?? (isAssigned ? "Toegewezen" : "Onbezet")}
                  </span>
                </span>
              </span>

              <span className={clsx(
                "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold sm:px-3 sm:text-sm",
                isOpen ? "border-dia-green bg-dia-green-light text-dia-green-dark" : "border-slate-200 bg-white text-slate-700",
              )}>
                {actionLabel}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
