"use client";

import { useConvexConnectionState, useMutation, useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { refereeAvailabilityApi, type RefereeAvailabilityChoice } from "@/lib/referee/availabilityApi";
import { availabilityDateKey, formatAvailabilityDate } from "@/lib/referee/availabilityDates";
import { getPlayWeekStartMs } from "@/lib/referee/playWeek";

const choices = [
  { value: "unset", label: "Niet opgegeven" },
  { value: "available", label: "Beschikbaar" },
  { value: "unavailable", label: "Niet beschikbaar" },
] as const;
const weekButton = "flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-800 hover:bg-slate-50 disabled:opacity-50";

function currentWeek() {
  return availabilityDateKey(getPlayWeekStartMs());
}

function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function RefereeAvailabilityPanel() {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="rounded-2xl bg-white px-4 shadow-sm"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-slate-900">
        Mijn beschikbaarheid
      </summary>
      {opened ? <AvailabilityDays /> : null}
    </details>
  );
}

function AvailabilityDays() {
  const [week, setWeek] = useState(currentWeek);
  const [pending, setPending] = useState<{ date: string; status: RefereeAvailabilityChoice } | null>(null);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState("");
  const inFlight = useRef(false);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => shiftDate(week, index)), [week]);
  const requests = useMemo(() => ({ own: { query: refereeAvailabilityApi.getOwn, args: { dates } } }), [dates]);
  const { own } = useQueries(requests);
  const availability: FunctionReturnType<typeof refereeAvailabilityApi.getOwn> | undefined | Error = own;
  const statuses = new Map(Array.isArray(availability) ? availability.map(({ date, status }) => [date, status]) : []);
  const { isWebSocketConnected } = useConvexConnectionState();
  const setOwn = useMutation(refereeAvailabilityApi.setOwn);

  function navigate(nextWeek: string) {
    if (inFlight.current) return;
    setWeek(nextWeek);
    setNotice("");
    setFailed("");
  }

  async function save(date: string, status: RefereeAvailabilityChoice) {
    if (!Array.isArray(availability) || !isWebSocketConnected || inFlight.current ||
      !dates.includes(date) || (statuses.get(date) ?? "unset") === status) return;
    inFlight.current = true;
    setPending({ date, status });
    setNotice("");
    setFailed("");
    try {
      await setOwn({ date, status });
      setNotice(`Beschikbaarheid voor ${formatAvailabilityDate(date)} opgeslagen.`);
    } catch (error) {
      setFailed(error instanceof ConvexError && typeof error.data === "string"
        ? error.data
        : "Opslaan kon niet worden bevestigd. Controleer je beschikbaarheid en probeer opnieuw.");
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  return (
    <div className="space-y-3 border-t border-slate-100 pb-4 pt-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={weekButton} aria-label="Vorige week" disabled={pending != null}
          onClick={() => navigate(shiftDate(week, -7))}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <div className="min-w-0 text-center">
          <p aria-live="polite" className="text-sm font-medium text-slate-800">
            {formatAvailabilityDate(dates[0])} t/m {formatAvailabilityDate(dates[6])}
          </p>
          <button type="button" className="min-h-11 px-2 text-sm font-medium text-dia-green disabled:text-slate-500"
            disabled={pending != null || week === currentWeek()} onClick={() => navigate(currentWeek())}>
            Deze week
          </button>
        </div>
        <button type="button" className={weekButton} aria-label="Volgende week" disabled={pending != null}
          onClick={() => navigate(shiftDate(week, 7))}>
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
      {availability === undefined ? (
        <p role="status" className="text-sm text-slate-600">Beschikbaarheid laden…</p>
      ) : availability instanceof Error ? (
        <p role="alert" className="text-sm text-red-700">Beschikbaarheid kon niet worden opgehaald.</p>
      ) : availability === null ? (
        <p className="text-sm text-slate-600">Je account kan hier geen beschikbaarheid doorgeven.</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100" aria-label="Beschikbaarheid per dag">
            {dates.map((date) => {
              const label = formatAvailabilityDate(date);
              return (
                <li key={date} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <time dateTime={date} className="text-sm font-medium text-slate-800">{label}</time>
                  <select
                    aria-label={`Beschikbaarheid voor ${label}`}
                    value={pending?.date === date ? pending.status : statuses.get(date) ?? "unset"}
                    disabled={pending != null || !isWebSocketConnected}
                    className="min-h-11 max-w-full rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-900 disabled:opacity-60"
                    onChange={(event) => {
                      const choice = choices.find(({ value }) => value === event.currentTarget.value);
                      if (choice) void save(date, choice.value);
                    }}
                  >
                    {choices.map(({ value, label: choiceLabel }) => <option key={value} value={value}>{choiceLabel}</option>)}
                  </select>
                </li>
              );
            })}
          </ul>
          {!isWebSocketConnected ? (
            <p role="status" className="text-sm text-slate-600">Opnieuw verbinden om je beschikbaarheid te wijzigen.</p>
          ) : null}
        </>
      )}
      {pending ? <p role="status" className="text-sm text-slate-600">Beschikbaarheid opslaan…</p> : null}
      {notice ? <p role="status" className="text-sm text-dia-green">{notice}</p> : null}
      {failed ? <p role="alert" className="text-sm text-red-700">{failed}</p> : null}
    </div>
  );
}
