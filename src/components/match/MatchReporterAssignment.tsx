"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { matchDutyApi } from "@/lib/matchDutyApi";
import type { Id } from "@/convex/_generated/dataModel";
import { normalizeEmail } from "@/lib/auth/adminAccess";

type Props = { matchId: Id<"matches"> };

export function MatchReporterAssignment({ matchId }: Props) {
  const duty = useQuery(matchDutyApi.get, { matchId });
  if (!duty?.canAssignReporter) return null;
  const code = duty.publicCode?.trim().toUpperCase();
  const inviteUrl = duty.reporterEmail && duty.cancelledAt == null && duty.status !== "finished"
    && code && /^[A-Z0-9]{6}$/.test(code) ? `https://dialive.online/live/${code}?tab=meer` : undefined;

  return (
    <details className="rounded-xl border border-slate-200 bg-white px-3">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-slate-900">
        Reporter beheren
      </summary>
      <p role="status" className="mb-2 wrap-anywhere text-sm text-slate-800">
        {duty.reporterEmail ? `Toegang voor ${duty.reporterEmail}.` : "Geen Reporter aangewezen."}
      </p>
      <ReporterAssignmentForm
        key={`${matchId}:${duty.reporterEmail ?? ""}:${inviteUrl ?? ""}`}
        matchId={matchId}
        reporterEmail={duty.reporterEmail ?? null}
        inviteUrl={inviteUrl}
      />
    </details>
  );
}

function ReporterAssignmentForm({ matchId, reporterEmail, inviteUrl }: Props & {
  reporterEmail: string | null;
  inviteUrl?: string;
}) {
  const assignReporter = useMutation(matchDutyApi.assignReporter);
  const { isWebSocketConnected } = useConvexConnectionState();
  const inputId = useId();
  const confirmationId = useId();
  const inFlight = useRef(false);
  const [email, setEmail] = useState(reporterEmail ?? "");
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"copied" | "manual">();

  const normalizedEmail = normalizeEmail(email);
  const canSave = normalizedEmail !== null && normalizedEmail !== reporterEmail
    && normalizedEmail.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const blocked = isSaving || !isWebSocketConnected;

  async function save(nextEmail: string | null) {
    if (blocked || inFlight.current || nextEmail === reporterEmail) return;
    inFlight.current = true;
    setIsSaving(true);
    setError(null);
    try {
      await assignReporter({ matchId, email: nextEmail });
      setConfirmRevoke(false);
    } catch (reason) {
      setError(reason instanceof ConvexError && typeof reason.data === "string"
        ? reason.data
        : "Reporter wijzigen is niet gelukt. Controleer je verbinding en probeer opnieuw.");
    } finally {
      setIsSaving(false);
      inFlight.current = false;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSave && !confirmRevoke) void save(normalizedEmail);
  }

  async function copyInvite() {
    if (!inviteUrl || blocked || confirmRevoke) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }

  return (
    <form className="space-y-3 pb-3 text-sm" onSubmit={handleSubmit}>
      <p className="text-slate-600">
        Gebruik het geverifieerde e-mailadres van het DIA-account van de Reporter. De toegang geldt voor deze wedstrijd.
      </p>
      <div>
        <label htmlFor={inputId} className="mb-1 block font-medium text-slate-900">E-mailadres van de Reporter</label>
        <input
          id={inputId}
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={blocked || confirmRevoke}
          className="min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 disabled:bg-slate-100"
        />
      </div>
      {confirmRevoke ? (
        <div role="group" aria-labelledby={confirmationId} className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <p id={confirmationId} className="text-red-900">De Reporter verliest direct toegang tot deze wedstrijd.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={blocked} onClick={() => void save(null)}
              className="min-h-11 rounded-lg bg-red-800 px-3 font-semibold text-white disabled:opacity-60">
              Intrekken bevestigen
            </button>
            <button type="button" disabled={isSaving} onClick={() => setConfirmRevoke(false)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 disabled:opacity-60">
              Annuleren
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={blocked || !canSave}
            className="min-h-11 rounded-lg bg-dia-green px-3 font-semibold text-white hover:bg-dia-green-dark disabled:opacity-60">
            {reporterEmail ? "E-mailadres wijzigen" : "Reporter aanwijzen"}
          </button>
          {reporterEmail ? (
            <button type="button" disabled={blocked} onClick={() => { setError(null); setConfirmRevoke(true); }}
              className="min-h-11 rounded-lg border border-red-200 px-3 font-semibold text-red-800 disabled:opacity-60">
              Reporter intrekken
            </button>
          ) : null}
          {inviteUrl ? (
            <button type="button" disabled={blocked} onClick={() => void copyInvite()}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 disabled:opacity-60">
              Kopieer Reporter-link
            </button>
          ) : null}
        </div>
      )}
      {inviteUrl && !blocked && !confirmRevoke && copyState === "copied" ? (
        <p role="status" className="text-slate-700">Reporter-link gekopieerd.</p>
      ) : null}
      {inviteUrl && !blocked && !confirmRevoke && copyState === "manual" ? (
        <label className="block text-slate-700">
          Selecteer en kopieer de Reporter-link
          <input readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" />
        </label>
      ) : null}
      {isSaving ? <p role="status" className="text-slate-700">Reporter bijwerken…</p> : null}
      {!isWebSocketConnected ? <p role="status" className="text-slate-700">Verbinding herstellen…</p> : null}
      {error ? <p role="alert" className="text-red-800">{error}</p> : null}
    </form>
  );
}
