"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import type {
  AssignmentBoardStatusFilter,
  AssignmentBoardVenueFilter,
  AssignmentTabItem,
} from "@/lib/admin/assignmentBoard";
import type {
  AssignmentBoardDateWindowFilter,
  AssignmentBoardRefereeNeedFilter,
} from "@/lib/admin/assignmentBoardWindowFilters";

const choiceClass = "min-h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-base text-slate-800 sm:text-sm";
const toggleClass = "min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 aria-pressed:border-dia-green aria-pressed:bg-dia-green-light aria-pressed:text-dia-green";

export function AssignmentBoardFilters({
  searchTerm,
  onSearchTermChange,
  venueFilter,
  onVenueFilterChange,
  teamFilter,
  onTeamFilterChange,
  teamOptions,
  refereeNeedFilter,
  onRefereeNeedFilterChange,
  dateWindowFilter,
  onDateWindowFilterChange,
  statusFilter,
  onStatusFilterChange,
  dayFilter,
  onDayFilterChange,
  dayOptions,
  openOnly,
  openCount,
  onOpenOnlyChange,
}: {
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  venueFilter: AssignmentBoardVenueFilter;
  onVenueFilterChange: (value: AssignmentBoardVenueFilter) => void;
  teamFilter: string;
  onTeamFilterChange: (value: string) => void;
  teamOptions: string[];
  refereeNeedFilter: AssignmentBoardRefereeNeedFilter;
  onRefereeNeedFilterChange: (value: AssignmentBoardRefereeNeedFilter) => void;
  dateWindowFilter: AssignmentBoardDateWindowFilter;
  onDateWindowFilterChange: (value: AssignmentBoardDateWindowFilter) => void;
  statusFilter: AssignmentBoardStatusFilter;
  onStatusFilterChange: (value: AssignmentBoardStatusFilter) => void;
  dayFilter: string;
  onDayFilterChange: (value: string) => void;
  dayOptions: AssignmentTabItem[];
  openOnly: boolean;
  openCount: number;
  onOpenOnlyChange: (value: boolean) => void;
}) {
  const hasExtraFilters = venueFilter !== "alle" || teamFilter !== "alle" ||
    refereeNeedFilter !== "alle" || dateWindowFilter !== "huidige-speelweek" ||
    statusFilter !== "alle" || dayFilter !== "alle";

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Wedstrijden filteren">
        <button className={toggleClass} type="button" aria-pressed={!openOnly} onClick={() => onOpenOnlyChange(false)}>
          Alle
        </button>
        <button className={toggleClass} type="button" aria-pressed={openOnly} onClick={() => onOpenOnlyChange(true)}>
          Zonder scheidsrechter ({openCount})
        </button>
      </div>

      <div className="flex w-full min-w-0 items-center gap-1.5 sm:w-auto">
        <label className="relative block min-w-0 flex-1 sm:w-56">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => onSearchTermChange(event.target.value)}
            aria-label="Zoek wedstrijd"
            placeholder="Zoek team of club"
            className="min-h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-2 text-base text-slate-800 sm:text-sm"
          />
        </label>

        <details className="group relative shrink-0">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 group-open:border-dia-green [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filters{hasExtraFilters ? " · actief" : ""}
          </summary>
          <div className="absolute right-0 top-full z-20 mt-1.5 grid max-h-[55dvh] w-[min(18rem,calc(100vw-2rem))] gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 shadow-lg">
            <label className="grid min-w-0 gap-1">
              Locatie
              <select value={venueFilter} onChange={(event) => onVenueFilterChange(event.target.value as AssignmentBoardVenueFilter)} className={choiceClass}>
                <option value="alle">Thuis en uit</option>
                <option value="thuis">Thuiswedstrijden</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1">
              Team
              <select value={teamFilter} onChange={(event) => onTeamFilterChange(event.target.value)} className={choiceClass}>
                <option value="alle">Alle teams</option>
                {teamOptions.map((teamName) => <option key={teamName} value={teamName}>{teamName}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1">
              Scheidsrechter nodig
              <select value={refereeNeedFilter} onChange={(event) => onRefereeNeedFilterChange(event.target.value as AssignmentBoardRefereeNeedFilter)} className={choiceClass}>
                <option value="alle">Alle leeftijdsgroepen</option>
                <option value="scheids-nodig">Alleen scheidsrechter nodig</option>
                <option value="coach-fluit-onder10">Coach fluit t/m O10</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1">
              Periode
              <select value={dateWindowFilter} onChange={(event) => onDateWindowFilterChange(event.target.value as AssignmentBoardDateWindowFilter)} className={choiceClass}>
                <option value="huidige-speelweek">Eén speelweek</option>
                <option value="drie-weekenden">Komende 3 weekenden</option>
                <option value="alles">Hele seizoen</option>
              </select>
            </label>
            {dayOptions.length > 1 && (
              <label className="grid min-w-0 gap-1">
                Speeldag
                <select value={dayFilter} onChange={(event) => onDayFilterChange(event.target.value)} className={choiceClass}>
                  <option value="alle">Alle speeldagen</option>
                  {dayOptions.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
            )}
            <label className="grid min-w-0 gap-1">
              Status
              <select value={statusFilter} onChange={(event) => onStatusFilterChange(event.target.value as AssignmentBoardStatusFilter)} className={choiceClass}>
                <option value="alle">Alle statussen</option>
                <option value="gepland">Alleen gepland</option>
                <option value="live">Alleen live</option>
                <option value="afgelopen">Alleen afgelopen</option>
              </select>
            </label>
          </div>
        </details>
      </div>
    </div>
  );
}
