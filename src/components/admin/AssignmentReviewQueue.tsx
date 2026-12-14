"use client";

import { useMemo, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQueries, useQuery, type RequestForQueries } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { refereeAvailabilityApi } from "@/lib/referee/availabilityApi";
import { availabilityDateKey } from "@/lib/referee/availabilityDates";
import { refereeReviewApi, type RefereeReviewDecision, type RefereeReviewItem } from "@/lib/referee/reviewApi";
import { activeSeasonKey } from "@/lib/season";
import { AssignmentBoardPanel } from "./AssignmentBoardPanel";
import type { ActiveRefereeOption, AssignmentBoardMatch } from "./types";

const queueRequests: RequestForQueries = { queue: { query: refereeReviewApi.getAdminQueue, args: {} } };
const dateLabel = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});
const actionClass = "min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 disabled:opacity-50";
const actionLabels = { assign: "Indelen", search: "Verder zoeken" };
const availabilityLabels = { available: "Beschikbaar", unavailable: "Verhinderd", unset: "Niet doorgegeven" };

function matchLabel(row: RefereeReviewItem) {
  return `${row.teamName} ${row.isHome ? "–" : "@"} ${row.opponent}`;
}

export function AssignmentReviewQueue() {
  const { queue } = useQueries(queueRequests) as { queue?: RefereeReviewItem[] | null | Error };
  const decide = useMutation(refereeReviewApi.decide);
  const { isWebSocketConnected } = useConvexConnectionState();
  const [intent, setIntent] = useState<{ args: FunctionArgs<typeof refereeReviewApi.decide>; row: RefereeReviewItem } | null>(null);
  const [search, setSearch] = useState<RefereeReviewItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const editorMatches = useQuery(api.admin.listAssignmentBoard, search ? { seasonKey: activeSeasonKey(search.scheduledAt) } : "skip") as AssignmentBoardMatch[] | undefined;
  const referees = useQuery(api.matches.listActiveReferees, search ? {} : "skip") as ActiveRefereeOption[] | undefined;
  const editableMatch = editorMatches?.find(({ _id }) => _id === search?.matchId);
  const rows = Array.isArray(queue) ? queue : [];
  const current = rows.find(({ matchId }) => matchId === intent?.args.matchId);
  const candidate = current?.status === "pending" ? current.candidate : undefined;
  const assigning = intent?.args.decision === "assign";
  const stale = intent != null && (current?.revision !== intent.args.revision || (assigning && (
    candidate?.refereeId !== intent.row.candidate?.refereeId || current?.scheduledAt !== intent.row.scheduledAt
  )));
  const assignment = assigning && !stale && candidate ? current : undefined;
  const availabilityMatchId = isWebSocketConnected ? assignment?.matchId : undefined;
  const availabilityRequests = useMemo((): RequestForQueries => availabilityMatchId
    ? { availability: { query: refereeAvailabilityApi.adminMatch, args: { matchId: availabilityMatchId } } }
    : {}, [availabilityMatchId]);
  const { availability } = useQueries(availabilityRequests) as {
    availability?: FunctionReturnType<typeof refereeAvailabilityApi.adminMatch> | Error;
  };
  const availabilityDate = assignment ? availabilityDateKey(assignment.scheduledAt) : undefined;
  const status = isWebSocketConnected && availability && !(availability instanceof Error) && availability.date === availabilityDate
    ? availability.entries.find(({ refereeId }) => refereeId === candidate?.refereeId)?.status ?? "unset"
    : undefined;
  const cannotAssign = status === "unavailable";
  const canConfirm = isWebSocketConnected && !busy
    && (retry || (!stale && (!assigning || (status !== undefined && !cannotAssign))));

  function dayAvailabilityMessage() {
    if (!isWebSocketConnected) return "Dagbeschikbaarheid tijdelijk niet beschikbaar zonder verbinding.";
    if (availability === undefined) return "Dagbeschikbaarheid laden…";
    if (availability instanceof Error) return "Dagbeschikbaarheid kon niet worden opgehaald.";
    if (availability === null) return "Dagbeschikbaarheid kon niet worden gecontroleerd.";
    if (status === undefined) return "De ontvangen dagbeschikbaarheid hoort bij een andere speeldag.";
    return `Dagbeschikbaarheid · ${availabilityLabels[status]}`;
  }

  function ask(row: RefereeReviewItem, decision: RefereeReviewDecision) {
    if (busy || intent || !isWebSocketConnected) return;
    setMessage("");
    setIntent({ row, args: { matchId: row.matchId, decision, revision: row.revision, requestId: crypto.randomUUID() } });
  }

  async function confirm() {
    if (!intent || running.current || !canConfirm) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await decide(intent.args);
      setIntent(null);
      setRetry(false);
      if (intent.args.decision === "search") setSearch(intent.row);
      setMessage(intent.args.decision === "assign" ? "Scheidsrechter ingedeeld." : "De wedstrijd staat open voor een andere scheidsrechter.");
    } catch (reason) {
      if (reason instanceof ConvexError && typeof reason.data === "string") {
        setIntent(null);
        setRetry(false);
        setMessage(reason.data);
      } else {
        setRetry(true);
        setMessage("De bevestiging is onzeker. Probeer dezelfde beoordeling opnieuw.");
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-label="Te beoordelen" className="min-w-0 space-y-3">
      <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">Te beoordelen</h2>
      {message && <p role="status" className="rounded-lg bg-dia-green-light px-3 py-2 text-sm text-dia-black">{message}</p>}
      {intent && (
        <section aria-label="Beoordeling bevestigen" className="space-y-2 rounded-xl border border-dia-green bg-white p-3">
          <h3 className="text-base font-semibold text-slate-900">{actionLabels[intent.args.decision]} bevestigen</h3>
          <p className="text-sm text-slate-700">{matchLabel(intent.row)}{intent.row.candidate ? ` · ${intent.row.candidate.name}` : ""}</p>
          {assignment && <p role="status" className="text-sm text-slate-700">{dayAvailabilityMessage()}</p>}
          {cannotAssign && !retry && <p className="text-sm text-slate-700">Deze scheidsrechter heeft doorgegeven op de wedstrijddag verhinderd te zijn. Kies Verder zoeken om een ander te vinden.</p>}
          {stale && !retry && <p role="status" className="text-sm text-slate-600">De wedstrijd of aanmelding is gewijzigd. Kies opnieuw.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={actionClass} disabled={busy || retry} onClick={() => setIntent(null)}>Annuleren</button>
            <button type="button" className={actionClass} disabled={!canConfirm} onClick={() => void confirm()}>
              {busy ? "Bezig…" : retry ? "Opnieuw proberen" : "Bevestigen"}
            </button>
          </div>
        </section>
      )}
      {queue === undefined ? <p role="status" className="text-sm text-slate-600">Aanmeldingen laden…</p>
        : queue === null || queue instanceof Error ? <p role="status" className="text-sm text-slate-600">De beoordelingen konden niet worden opgehaald.</p>
        : rows.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Geen wedstrijden te beoordelen.</p>
        : <ul className="space-y-2" aria-label="Wedstrijden te beoordelen">
          {rows.map((row) => (
            <li key={row.matchId} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
              <h3 className="break-words text-base font-semibold text-slate-900">{matchLabel(row)}</h3>
              <p className="text-sm text-slate-600">{dateLabel.format(row.scheduledAt)} · {row.status === "searching" ? "Verder zoeken" : row.candidate?.name ?? "Aanmelding"}</p>
              <div className="flex flex-wrap gap-2">
                {row.status === "pending" && row.candidate && (
                  <button type="button" className={actionClass} disabled={intent != null || !isWebSocketConnected}
                    onClick={() => ask(row, "assign")}>Indelen</button>
                )}
                <button type="button" className={actionClass} disabled={intent != null || !isWebSocketConnected}
                  onClick={() => row.status === "searching" ? setSearch(row) : ask(row, "search")}>Verder zoeken</button>
              </div>
            </li>
          ))}
        </ul>}
      {editableMatch ? (
        <AssignmentBoardPanel key={editableMatch._id} match={editableMatch} referees={referees}
          onClose={() => setSearch(null)} onStatusMessage={setMessage} />
      ) : search && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-slate-600">{editorMatches === undefined ? "Wedstrijd laden…" : "Open de wedstrijd vanuit Toewijzing."}</p>
          <button type="button" className={actionClass} onClick={() => setSearch(null)}>Sluiten</button>
        </div>
      )}
    </section>
  );
}
