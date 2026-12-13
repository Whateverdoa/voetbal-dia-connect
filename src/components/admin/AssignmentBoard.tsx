"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useQueries, useQuery, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import {
  filterAssignmentBoardMatches,
  filterAssignmentBoardVenueMatches,
  getAssignmentClubTabs,
  getAssignmentDateTabs,
  getVisibleAssignmentBoardMatches,
  isAssignmentOpen,
  type AssignmentBoardStatusFilter,
  type AssignmentBoardVenueFilter,
} from "@/lib/admin/assignmentBoard";
import {
  filterAssignmentBoardDateWindow,
  filterAssignmentBoardRefereeNeeds,
  getAssignmentWeekBounds,
  type AssignmentBoardDateWindowFilter,
  type AssignmentBoardRefereeNeedFilter,
} from "@/lib/admin/assignmentBoardWindowFilters";
import { getPlayWeekStartMs } from "@/lib/referee/playWeek";
import { refereeAvailabilityApi } from "@/lib/referee/availabilityApi";
import { availabilityDateKey, formatAvailabilityDate } from "@/lib/referee/availabilityDates";
import { activeSeasonKey } from "@/lib/season";
import { AssignmentBoardPanel } from "./AssignmentBoardPanel";
import { AssignmentBoardTable } from "./AssignmentBoardTable";
import { AssignmentBoardFilters } from "./AssignmentBoardFilters";
import { ClaimWindowStrip } from "./ClaimWindowStrip";
import { MatchForm } from "./MatchForm";
import type { ActiveRefereeOption, AssignmentBoardMatch } from "./types";

const dayMs = 24 * 60 * 60 * 1000;
const weekFormatter = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  day: "numeric",
  month: "long",
});
const weekButtonClass = "inline-flex min-h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";

export function AssignmentBoard() {
  const boardData = useQuery(api.admin.listAssignmentBoard, {
    seasonKey: activeSeasonKey(),
  }) as AssignmentBoardMatch[] | undefined;
  const teams = useQuery(api.admin.listAllTeams);
  const coaches = useQuery(api.admin.listCoaches);
  const referees = useQuery(api.matches.listActiveReferees) as ActiveRefereeOption[] | undefined;

  const [searchTerm, setSearchTerm] = useState("");
  const [teamFilter, setTeamFilter] = useState("alle");
  const [statusFilter, setStatusFilter] = useState<AssignmentBoardStatusFilter>("alle");
  const [venueFilter, setVenueFilter] = useState<AssignmentBoardVenueFilter>("alle");
  const [refereeNeedFilter, setRefereeNeedFilter] = useState<AssignmentBoardRefereeNeedFilter>("alle");
  const [dateWindowFilter, setDateWindowFilter] =
    useState<AssignmentBoardDateWindowFilter>("huidige-speelweek");
  const [now] = useState(Date.now);
  const [weekOffset, setWeekOffset] = useState(0);
  const [openOnly, setOpenOnly] = useState(false);
  const [preferredClubId, setPreferredClubId] = useState("");
  const [dayFilter, setDayFilter] = useState("alle");
  const [selectedMatchId, setSelectedMatchId] = useState<AssignmentBoardMatch["_id"] | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const referenceTime = weekOffset === 0 ? now : getPlayWeekStartMs(now) + (weekOffset * 7 + 1) * dayMs;
  const { weekStart, weekEnd } = getAssignmentWeekBounds(referenceTime);
  const singleWeek = dateWindowFilter === "huidige-speelweek";
  const availabilityDates = useMemo(() => singleWeek
    ? Array.from({ length: 7 }, (_, index) => availabilityDateKey(weekStart + (index + 0.5) * dayMs))
    : [...new Set((boardData ?? []).flatMap(({ dateKey, scheduledAt }) =>
      dateKey === dayFilter && scheduledAt !== undefined ? [availabilityDateKey(scheduledAt)] : []))].slice(0, 7),
  [boardData, dayFilter, singleWeek, weekStart]);
  const availabilityQueries = useMemo((): RequestForQueries => boardData && availabilityDates.length > 0
    ? { availability: { query: refereeAvailabilityApi.adminDays, args: { dates: availabilityDates } } }
    : {}, [availabilityDates, boardData]);
  const { availability } = useQueries(availabilityQueries);
  const availabilityResult: FunctionReturnType<typeof refereeAvailabilityApi.adminDays> | Error | undefined = availability;

  if (boardData === undefined) {
    return <p className="py-6 text-sm text-slate-600" role="status">Wedstrijden laden…</p>;
  }

  const availabilityByDate = new Map(
    (Array.isArray(availabilityResult) ? availabilityResult : [])
      .filter(({ date }) => availabilityDates.includes(date)).map((day) => [day.date, day]),
  );
  const periodLabel = singleWeek
    ? weekFormatter.formatRange(weekStart, weekEnd - 1)
    : dateWindowFilter === "drie-weekenden" ? "Komende 3 weekenden" : "Hele seizoen";
  const clubOptions = getAssignmentClubTabs(boardData);
  const defaultClub = clubOptions.find(({ label }) => /\bDIA\b/i.test(label)) ?? clubOptions[0];
  const clubId = clubOptions.some(({ key }) => key === preferredClubId)
    ? preferredClubId
    : defaultClub?.key ?? "";
  const clubMatches = boardData.filter((match) => match.clubId === clubId);
  const periodMatches = filterAssignmentBoardDateWindow(clubMatches, dateWindowFilter, {
    at: referenceTime,
    includeOngoing: !singleWeek,
  });
  const dayOptions = getAssignmentDateTabs(periodMatches, clubId);
  const activeDay = dayOptions.some(({ key }) => key === dayFilter) ? dayFilter : "alle";
  const locationMatches = filterAssignmentBoardVenueMatches(periodMatches, venueFilter);
  const teamOptions = Array.from(new Set(clubMatches.map(({ teamName }) => teamName)))
    .sort((left, right) => left.localeCompare(right, "nl-NL"));
  const scopedMatches = filterAssignmentBoardRefereeNeeds(
    activeDay === "alle" ? locationMatches : locationMatches.filter(({ dateKey }) => dateKey === activeDay),
    refereeNeedFilter,
  );
  const searchedMatches = filterAssignmentBoardMatches(scopedMatches, deferredSearchTerm, statusFilter, teamFilter);
  const openMatches = searchedMatches.filter(isAssignmentOpen);
  const visibleMatches = openOnly ? openMatches : searchedMatches;
  const visibleDays = getAssignmentDateTabs(visibleMatches, clubId).map((day) => ({
    ...day,
    matches: getVisibleAssignmentBoardMatches(visibleMatches, clubId, day.key),
  }));
  const firstMatch = visibleDays[0]?.matches[0];
  const firstOpenMatch = firstMatch && !isAssignmentOpen(firstMatch)
    ? visibleDays.flatMap(({ matches }) => matches).find(isAssignmentOpen)
    : undefined;
  const selectedMatch = boardData.find(({ _id }) => _id === selectedMatchId);

  function moveWeek(direction: number) {
    setWeekOffset((previous) => previous + direction);
    setDayFilter("alle");
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Wedstrijden</h2>
        <button
          type="button"
          aria-label="Nieuwe wedstrijd"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-dia-green px-3 text-sm font-semibold text-white hover:bg-dia-green-dark"
        >
          <Plus size={16} aria-hidden="true" />
          <span className="min-[370px]:hidden">Nieuw</span>
          <span className="hidden min-[370px]:inline">Nieuwe wedstrijd</span>
        </button>
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {clubOptions.length > 1 && (
            <select
              aria-label="Club"
              value={clubId}
              onChange={(event) => { setPreferredClubId(event.target.value); setDayFilter("alle"); setTeamFilter("alle"); }}
              className="min-h-11 min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 text-base text-slate-800 sm:text-sm"
            >
              {clubOptions.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
            </select>
          )}
          <div className="flex min-w-0 items-center gap-1.5" role="group" aria-label="Speelweek">
            {singleWeek && (
              <button type="button" aria-label="Vorige week" onClick={() => moveWeek(-1)} className={weekButtonClass}>
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
            )}
            <span className="min-w-0 px-0.5 text-center text-sm font-semibold text-slate-800" aria-live="polite">
              {periodLabel}
            </span>
            {singleWeek && (
              <button type="button" aria-label="Volgende week" onClick={() => moveWeek(1)} className={weekButtonClass}>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
            {singleWeek && weekOffset !== 0 && (
              <button
                type="button"
                onClick={() => { setWeekOffset(0); setDayFilter("alle"); }}
                className="min-h-11 rounded-lg px-2 text-sm font-medium text-dia-green hover:underline"
              >
                Deze week
              </button>
            )}
          </div>
        </div>
        <ClaimWindowStrip onStatusMessage={setStatusMessage} />
      </div>

      {firstOpenMatch && (
        <section aria-label="Openstaande wedstrijd" className="min-w-0 space-y-1.5 min-[390px]:hidden">
          <h3 className="text-sm font-semibold text-slate-600">
            Scheidsrechter nodig · {firstOpenMatch.dateLabel}
          </h3>
          <AssignmentBoardTable matches={[firstOpenMatch]} selectedMatchId={selectedMatchId} onSelect={setSelectedMatchId} />
        </section>
      )}

      <AssignmentBoardFilters
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        venueFilter={venueFilter}
        onVenueFilterChange={setVenueFilter}
        teamFilter={teamFilter}
        onTeamFilterChange={setTeamFilter}
        teamOptions={teamOptions}
        refereeNeedFilter={refereeNeedFilter}
        onRefereeNeedFilterChange={setRefereeNeedFilter}
        dateWindowFilter={dateWindowFilter}
        onDateWindowFilterChange={(value) => { setDateWindowFilter(value); setWeekOffset(0); setDayFilter("alle"); }}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        dayFilter={activeDay}
        onDayFilterChange={setDayFilter}
        dayOptions={dayOptions}
        openOnly={openOnly}
        openCount={openMatches.length}
        onOpenOnlyChange={setOpenOnly}
      />

      {statusMessage && (
        <div role="status" className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-dia-green/20 bg-dia-green-light px-3 text-sm text-dia-black">
          <span className="min-w-0 break-words">{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage("")} className="inline-flex min-h-11 shrink-0 items-center px-1.5" aria-label="Melding sluiten">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="min-w-0 space-y-3" aria-label="Wedstrijdprogramma">
        {availabilityResult instanceof Error && <p role="status" className="text-sm text-slate-600">Dagbeschikbaarheid kon niet worden opgehaald.</p>}
        {visibleDays.map(({ key, label, matches }) => {
          const matchDates = new Set(matches.flatMap(({ scheduledAt }) =>
            scheduledAt === undefined ? [] : [availabilityDateKey(scheduledAt)]));
          return (
            <section className="min-w-0 space-y-1.5" key={key} aria-label={label}>
              <h3 className="text-sm font-semibold text-slate-600">{label}</h3>
              {[...matchDates].map((date) => {
                const day = availabilityByDate.get(date);
                if (!day) return null;
                const unknown = referees ? Math.max(0, referees.length - day.available - day.unavailable) : null;
                return (
                  <p key={date} className="text-xs text-slate-600">
                    {date === key ? "Beschikbaarheid" : `Beschikbaarheid ${formatAvailabilityDate(date)}`} · {day.available} beschikbaar · {day.unavailable} niet beschikbaar{unknown == null ? "" : ` · ${unknown} niet doorgegeven`}
                  </p>
                );
              })}
              <AssignmentBoardTable
                matches={matches}
                selectedMatchId={selectedMatchId}
                onSelect={setSelectedMatchId}
              />
            </section>
          );
        })}
        {visibleDays.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-sm text-slate-600">
            {openOnly ? "Geen wedstrijden zonder scheidsrechter in deze selectie." : "Geen wedstrijden in deze selectie."}
          </p>
        )}
      </div>

      {selectedMatch && (
        <AssignmentBoardPanel key={selectedMatch._id} match={selectedMatch} referees={referees} onClose={() => setSelectedMatchId(null)} onStatusMessage={setStatusMessage} />
      )}

      {isCreateOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm" onClick={() => setIsCreateOpen(false)} />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-xl md:inset-x-auto md:inset-y-4 md:right-4 md:w-[620px] md:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-lg font-semibold text-slate-900">Nieuwe wedstrijd</h3>
              <button type="button" onClick={() => setIsCreateOpen(false)} className="inline-flex min-h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Formulier sluiten">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="pt-3">
              <MatchForm
                teams={teams}
                coaches={coaches}
                referees={referees}
                mode="embedded"
                onCancel={() => setIsCreateOpen(false)}
                onCreated={(publicCode) => {
                  setStatusMessage("Wedstrijd aangemaakt. Code: " + publicCode);
                  setIsCreateOpen(false);
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
