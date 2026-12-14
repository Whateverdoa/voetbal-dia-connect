"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQueries, useQuery, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import clsx from "clsx";
import { AlertTriangle, Check, Flag, Plus, Save, Trash2, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getQualificationState } from "@/lib/admin/assignmentBoard";
import { formatDateTimeInput } from "@/lib/dateUtils";
import { refereeAvailabilityApi } from "@/lib/referee/availabilityApi";
import { availabilityDateKey, formatAvailabilityDate } from "@/lib/referee/availabilityDates";
import { formatMatchDate } from "@/types/publicMatch";
import type { ActiveRefereeOption, AssignmentBoardMatch } from "./types";
import { MatchVersusLogos } from "@/components/MatchVersusLogos";
import { MatchReporterAssignment } from "@/components/match/MatchReporterAssignment";
import { AssignmentReviewMode } from "./AssignmentReviewMode";

const qualificationStyles = {
  geschikt: "bg-dia-green-light text-dia-black",
  mogelijk: "bg-amber-100 text-amber-700",
  onbekend: "bg-slate-200 text-slate-600",
};

const availabilityLabels = {
  available: { label: "Beschikbaar", style: "bg-dia-green-light text-dia-black" },
  unavailable: { label: "Niet beschikbaar", style: "bg-amber-100 text-amber-800" },
  unset: { label: "Niet doorgegeven", style: "bg-slate-100 text-slate-600" },
};

export function AssignmentBoardPanel({
  match,
  referees,
  onClose,
  onStatusMessage,
}: {
  match: AssignmentBoardMatch;
  referees: ActiveRefereeOption[] | undefined;
  onClose: () => void;
  onStatusMessage: (message: string) => void;
}) {
  const updateMatch = useMutation(api.admin.updateMatch);
  const { isWebSocketConnected } = useConvexConnectionState();
  const addPlayerToMatch = useMutation(api.admin.addPlayerToMatch);
  const createPlayerAndAddToMatch = useMutation(api.admin.createPlayerAndAddToMatch);
  const deleteMatch = useMutation(api.admin.deleteMatch);
  const playersNotInMatch = useQuery(
    api.admin.listTeamPlayersNotInMatch,
    match.status === "scheduled" ? { matchId: match._id } : "skip"
  );

  const [opponent, setOpponent] = useState(match.opponent);
  const [isHome, setIsHome] = useState(match.isHome);
  const [scheduledAt, setScheduledAt] = useState(formatDateTimeInput(match.scheduledAt));
  const [selectedRefereeId, setSelectedRefereeId] = useState<string>(match.refereeId ?? "");
  const [addPlayerId, setAddPlayerId] = useState("");
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newPlayerNumber, setNewPlayerNumber] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [panelMessage, setPanelMessage] = useState("");
  const savedDay = match.scheduledAt === undefined ? null : availabilityDateKey(match.scheduledAt);
  const kickoffChanged = scheduledAt !== "" && scheduledAt !== formatDateTimeInput(match.scheduledAt);
  const draftTime = kickoffChanged ? Date.parse(scheduledAt) : match.scheduledAt;
  const draftDay = draftTime !== undefined && Number.isFinite(draftTime) ? availabilityDateKey(draftTime) : null;
  const dayChanged = draftDay !== savedDay;
  const refereeChanged = selectedRefereeId !== (match.refereeId ?? "");
  const newRefereeId = refereeChanged && selectedRefereeId ? selectedRefereeId as Id<"referees"> : null;
  const checkAvailability = newRefereeId !== null && draftDay !== null
    && (match.status === "scheduled" || match.status === "lineup");
  const availabilityMatchId = isWebSocketConnected && savedDay && !dayChanged ? match._id : null;
  const candidateDate = isWebSocketConnected && checkAvailability && dayChanged ? draftDay : null;
  const candidateRefereeId = candidateDate ? newRefereeId : null;
  const availabilityQueries = useMemo((): RequestForQueries => availabilityMatchId
    ? { availability: { query: refereeAvailabilityApi.adminMatch, args: { matchId: availabilityMatchId } } }
    : candidateDate && candidateRefereeId
      ? { candidate: { query: refereeAvailabilityApi.adminCandidateDay, args: { date: candidateDate, refereeId: candidateRefereeId } } }
      : {}, [availabilityMatchId, candidateDate, candidateRefereeId]);
  const { availability: availabilityResult, candidate: candidateResult } = useQueries(availabilityQueries) as {
    availability?: FunctionReturnType<typeof refereeAvailabilityApi.adminMatch> | Error;
    candidate?: FunctionReturnType<typeof refereeAvailabilityApi.adminCandidateDay> | Error;
  };
  const refereeAvailability = availabilityResult && !(availabilityResult instanceof Error) && availabilityResult.date === savedDay && !dayChanged
    ? new Map(availabilityResult.entries.map(({ refereeId, status }) => [refereeId, status]))
    : null;
  const selectedAvailability = candidateResult && !(candidateResult instanceof Error)
    && candidateResult.date === candidateDate && candidateResult.refereeId === newRefereeId
    ? candidateResult.status
    : newRefereeId && refereeAvailability ? refereeAvailability.get(newRefereeId) ?? "unset" : undefined;
  const activeAvailabilityResult = dayChanged ? candidateResult : availabilityResult;
  const canSave = isWebSocketConnected && !saving && !!opponent.trim()
    && (!checkAvailability || (selectedAvailability !== undefined && selectedAvailability !== "unavailable"));
  const panelId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    headingRef.current?.focus({ preventScroll: true });

    return () => {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    setOpponent(match.opponent);
    setIsHome(match.isHome);
    setScheduledAt(formatDateTimeInput(match.scheduledAt));
    setSelectedRefereeId(match.refereeId ?? "");
    setAddPlayerId("");
    setNewPlayerName("");
    setNewPlayerNumber("");
    setConfirmDelete(false);
    setSaving(false);
  }, [match]);

  const selectedReferee = referees?.find((referee) => referee.id === selectedRefereeId);
  const selectedQualificationState = getQualificationState(
    match.matchQualificationTags,
    selectedReferee?.qualificationTags
  );

  function resetFields() {
    setOpponent(match.opponent);
    setIsHome(match.isHome);
    setScheduledAt(formatDateTimeInput(match.scheduledAt));
    setSelectedRefereeId(match.refereeId ?? "");
    setAddPlayerId("");
    setNewPlayerName("");
    setNewPlayerNumber("");
    setConfirmDelete(false);
  }

  function reportStatus(message: string) {
    setPanelMessage(message);
    onStatusMessage(message);
  }

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      await updateMatch({
        matchId: match._id,
        ...(opponent.trim() !== match.opponent ? { opponent: opponent.trim() } : {}),
        ...(isHome !== match.isHome ? { isHome } : {}),
        ...(kickoffChanged ? { scheduledAt: draftTime } : {}),
        ...(refereeChanged ? { refereeId: newRefereeId } : {}),
        ...(newRefereeId ? { expectedRefereeScheduledAt: match.scheduledAt ?? null } : {}),
      });
      reportStatus("Wedstrijd bijgewerkt");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Onbekende fout";
      reportStatus(`Fout: ${message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddPlayer() {
    if (!addPlayerId) return;
    try {
      await addPlayerToMatch({ matchId: match._id, playerId: addPlayerId as Id<"players"> });
      setAddPlayerId("");
      reportStatus("Speler toegevoegd");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Onbekende fout";
      reportStatus(`Fout: ${message}`);
    }
  }

  async function handleCreatePlayer() {
    if (!newPlayerName.trim()) return;
    try {
      await createPlayerAndAddToMatch({
        matchId: match._id,
        name: newPlayerName.trim(),
        number: newPlayerNumber ? Number.parseInt(newPlayerNumber, 10) : undefined,
      });
      setNewPlayerName("");
      setNewPlayerNumber("");
      reportStatus("Nieuwe speler aangemaakt en toegevoegd");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Onbekende fout";
      reportStatus(`Fout: ${message}`);
    }
  }

  async function handleDelete() {
    try {
      await deleteMatch({ matchId: match._id });
      onStatusMessage("Wedstrijd verwijderd");
      onClose();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Onbekende fout";
      reportStatus(`Fout: ${message}`);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${panelId}-heading`}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 m-0 h-dvh w-full max-h-none max-w-none items-center justify-center overflow-hidden bg-transparent p-3 backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm sm:p-6 [&[open]]:flex"
    >
      <div className="flex min-h-0 w-full max-h-full max-w-[48rem] flex-col overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 flex-1 pr-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-dia-black">Wedstrijdpaneel</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <MatchVersusLogos
                isHome={match.isHome}
                teamName={match.teamName}
                opponent={match.opponent}
                teamLogoUrl={match.teamLogoUrl}
                clubLogoUrl={match.clubLogoUrl}
                opponentLogoUrl={match.opponentLogoUrl}
                size="md"
              />
              <h2 id={`${panelId}-heading`} ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-900">
                {match.teamName}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-100" aria-label="Paneel sluiten">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <div className="space-y-5">
            <section aria-labelledby={`${panelId}-assignment`} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h3 id={`${panelId}-assignment`} className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Toewijzing</h3>
                <span className={clsx("rounded-full px-2.5 py-1 text-xs font-semibold", qualificationStyles[selectedQualificationState])}>
                  {selectedQualificationState}
                </span>
              </div>

              {refereeAvailability && savedDay && (
                <p className="mt-2 text-xs text-slate-600">Beschikbaarheid op {formatAvailabilityDate(savedDay)}</p>
              )}
              {dayChanged && !checkAvailability && <p className="mt-2 text-xs text-slate-600">Kies een nieuwe scheidsrechter om de beschikbaarheid op de nieuwe datum te controleren.</p>}
              {checkAvailability && !isWebSocketConnected && (
                <p role="status" className="mt-2 text-xs text-slate-600">Dagbeschikbaarheid tijdelijk niet beschikbaar zonder verbinding.</p>
              )}
              {checkAvailability && isWebSocketConnected && selectedAvailability === undefined && (
                <p role="status" className="mt-2 text-xs text-slate-600">{activeAvailabilityResult === undefined
                  ? "Dagbeschikbaarheid laden…" : "Dagbeschikbaarheid kon niet worden gecontroleerd."}</p>
              )}
              {checkAvailability && selectedAvailability === "unavailable" && (
                <p role="status" className="mt-2 text-xs text-slate-600">Deze scheidsrechter is verhinderd op de wedstrijddag. Kies iemand anders.</p>
              )}
              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  aria-pressed={!selectedRefereeId}
                  onClick={() => setSelectedRefereeId("")}
                  className={clsx(
                    "flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition",
                    selectedRefereeId ? "border-slate-200 bg-slate-50 hover:border-slate-300" : "border-dia-green bg-dia-green-light"
                  )}
                >
                  <div>
                    <div className="font-medium text-slate-800">Geen scheidsrechter</div>
                    <div className="text-xs text-slate-500">Nog niet toewijzen</div>
                  </div>
                  {!selectedRefereeId && <Check size={16} className="text-dia-black" />}
                </button>

                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {referees?.map((referee) => {
                    const qualificationState = getQualificationState(match.matchQualificationTags, referee.qualificationTags);
                    const isSelected = selectedRefereeId === referee.id;
                    const availability = refereeAvailability ? refereeAvailability.get(referee.id) ?? "unset"
                      : isSelected && candidateDate ? selectedAvailability : undefined;
                    const status = availability ? availabilityLabels[availability] : undefined;
                    const unavailable = !isSelected && availability === "unavailable" && (match.status === "scheduled" || match.status === "lineup");
                    return (
                      <button
                        key={referee.id}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={unavailable}
                        onClick={() => setSelectedRefereeId(referee.id)}
                        className={clsx(
                          "flex w-full items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition disabled:opacity-60",
                          isSelected ? "border-dia-green bg-dia-green-light" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                        )}
                      >
                        <div>
                          <div className="flex items-center gap-2 font-medium text-slate-800">
                            <Flag size={14} className="text-slate-400" />
                            {referee.name}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {referee.qualificationTags.length > 0 ? (
                              referee.qualificationTags.map((tag) => (
                                <span key={tag} className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-600">
                                  {tag}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400">Nog geen kwalificaties</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <span className={clsx("rounded-full px-2.5 py-1 text-xs font-semibold", qualificationStyles[qualificationState])}>
                            {qualificationState}
                          </span>
                          {status && <span className={clsx("rounded-full px-2.5 py-1 text-xs font-medium", status.style)}>{status.label}</span>}
                          {isSelected && <Check size={16} className="text-dia-black" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {match.cancelledAt == null && (match.status === "scheduled" || match.status === "lineup") && (
              <AssignmentReviewMode matchId={match._id} />
            )}
            <MatchReporterAssignment matchId={match._id} />

            <section className="rounded-3xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Wedstrijd</h3>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 shadow-sm">{match.publicCode}</span>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor={`${panelId}-opponent`} className="mb-1 block text-sm font-medium text-slate-600">Tegenstander</label>
                  <input
                    id={`${panelId}-opponent`}
                    type="text"
                    value={opponent}
                    onChange={(event) => setOpponent(event.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-dia-green"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div id={`${panelId}-venue`} className="mb-1 block text-sm font-medium text-slate-600">Thuis / Uit</div>
                    <div role="group" aria-labelledby={`${panelId}-venue`} className="grid grid-cols-2 gap-2">
                      <button type="button" aria-pressed={isHome} onClick={() => setIsHome(true)} className={clsx("rounded-2xl px-4 py-3 text-sm font-semibold transition", isHome ? "bg-dia-green text-white" : "bg-white text-slate-600")}>
                        Thuis
                      </button>
                      <button type="button" aria-pressed={!isHome} onClick={() => setIsHome(false)} className={clsx("rounded-2xl px-4 py-3 text-sm font-semibold transition", !isHome ? "bg-dia-green text-white" : "bg-white text-slate-600")}>
                        Uit
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`${panelId}-schedule`} className="mb-1 block text-sm font-medium text-slate-600">Datum/tijd</label>
                    <input
                      id={`${panelId}-schedule`}
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(event) => setScheduledAt(event.target.value)}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-dia-green"
                    />
                  </div>
                </div>

                <div className="grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Status</div>
                    <div className="mt-1 font-medium text-slate-700">{match.status}</div>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-3">
                    <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Coach</div>
                    <div className="mt-1 font-medium text-slate-700">{match.coachName ?? "Nog niet gekoppeld"}</div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-500">
                  <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Gepland</div>
                  <div className="mt-1 font-medium text-slate-700">
                    {match.scheduledAt ? formatMatchDate(match.scheduledAt) : "Nog geen datum"}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {match.matchQualificationTags.map((tag) => (
                      <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Acties</h3>

              {match.status === "scheduled" && (
                <div className="mt-4 space-y-4">
                  <div>
                    <label htmlFor={`${panelId}-existing-player`} className="mb-1 block text-sm font-medium text-slate-600">Speler toevoegen</label>
                    <div className="flex gap-2">
                      <select
                        id={`${panelId}-existing-player`}
                        value={addPlayerId}
                        onChange={(event) => setAddPlayerId(event.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-dia-green"
                      >
                        <option value="">Bestaande speler selecteren...</option>
                        {playersNotInMatch?.map((player) => (
                          <option key={player.id} value={player.id}>
                            {player.number ? `${player.number}. ` : ""}
                            {player.name}
                          </option>
                        ))}
                      </select>
                      <button type="button" aria-label="Geselecteerde speler toevoegen" onClick={handleAddPlayer} disabled={!addPlayerId} className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:text-slate-300">
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`${panelId}-new-player`} className="mb-1 block text-sm font-medium text-slate-600">Nieuwe speler</label>
                    <div className="grid gap-2 sm:grid-cols-[1fr_88px_auto]">
                      <input
                        id={`${panelId}-new-player`}
                        type="text"
                        value={newPlayerName}
                        onChange={(event) => setNewPlayerName(event.target.value)}
                        placeholder="Naam nieuwe speler"
                        className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-dia-green"
                      />
                      <input
                        type="number"
                        aria-label="Rugnummer"
                        value={newPlayerNumber}
                        onChange={(event) => setNewPlayerNumber(event.target.value)}
                        placeholder="Nr"
                        className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-dia-green"
                      />
                      <button type="button" onClick={handleCreatePlayer} disabled={!newPlayerName.trim()} className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:text-slate-300">
                        Maak aan
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className={match.status === "scheduled" ? "mt-5 border-t border-slate-100 pt-5" : "mt-4"}>
                {!confirmDelete ? (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50">
                    <Trash2 size={16} />
                    Wedstrijd verwijderen
                  </button>
                ) : (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold">Weet je het zeker?</p>
                        <p className="mt-1">Spelers en events van deze wedstrijd worden ook verwijderd.</p>
                      </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={handleDelete} className="rounded-2xl bg-red-600 px-4 py-2 font-semibold text-white">
                        Ja, verwijderen
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-2xl border border-red-200 px-4 py-2 font-semibold text-red-700">
                        Nee
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
        <footer className="shrink-0 space-y-2 border-t border-slate-200 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3">
          <p role="status" className={panelMessage ? "wrap-anywhere text-sm text-slate-700" : "sr-only"}>
            {panelMessage}
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={resetFields} className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
              Annuleren
            </button>
            <button type="button" onClick={handleSave} disabled={!canSave} className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-dia-green px-5 py-3 text-sm font-semibold text-white transition hover:bg-dia-green-dark disabled:bg-slate-300 md:flex-none">
              <Save size={16} />
              {saving ? "Opslaan..." : "Opslaan"}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
