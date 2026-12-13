"use client";

import { useMemo, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQueries, type RequestForQueries } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionArgs } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { refereeReviewApi, type RefereeReviewMode } from "@/lib/referee/reviewApi";

const actionClass = "min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 disabled:opacity-50";

export function AssignmentReviewMode({ matchId }: { matchId: Id<"matches"> }) {
  const requests = useMemo((): RequestForQueries => ({ mode: { query: refereeReviewApi.getAdminMode, args: { matchId } } }), [matchId]);
  const { mode } = useQueries(requests) as { mode?: RefereeReviewMode | Error | null };
  const setMode = useMutation(refereeReviewApi.setMode);
  const { isWebSocketConnected } = useConvexConnectionState();
  const [intent, setIntent] = useState<FunctionArgs<typeof refereeReviewApi.setMode> | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const state = mode && !(mode instanceof Error) ? mode : null;
  const stale = intent != null && state?.revision !== intent.revision;

  async function save() {
    if (!intent || running.current || !isWebSocketConnected || (!retry && stale)) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await setMode(intent);
      setIntent(null);
      setRetry(false);
      setMessage(intent.enabled ? "Aanmeldingen gaan eerst naar Te beoordelen." : "Scheidsrechters kunnen weer direct claimen.");
    } catch (reason) {
      if (reason instanceof ConvexError && typeof reason.data === "string") {
        setIntent(null);
        setRetry(false);
        setMessage(reason.data);
      } else {
        setRetry(true);
        setMessage("Opslaan kon niet worden bevestigd. Probeer dezelfde wijziging opnieuw.");
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  if (!state && !intent) return mode instanceof Error
    ? <p className="mt-3 text-sm text-slate-600" role="status">Beoordelingsinstelling kon niet worden opgehaald.</p> : null;

  return (
    <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm font-semibold text-slate-900">Eerst beoordelen</p>
      <p className="text-xs text-slate-600">
        {state?.enabled ? "Aanmeldingen staan in Te beoordelen." : "Schakel in om aanmeldingen eerst te beoordelen."}
      </p>
      {intent ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-800">{intent.enabled ? "Eerst beoordelen inschakelen?" : "Direct claimen inschakelen?"}</p>
          {stale && !retry && <p role="status" className="text-xs text-slate-600">De wedstrijd is gewijzigd. Kies opnieuw.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={actionClass} disabled={busy || retry} onClick={() => setIntent(null)}>Annuleren</button>
            <button type="button" className={actionClass} disabled={busy || !isWebSocketConnected || (stale && !retry)} onClick={() => void save()}>
              {busy ? "Bezig…" : retry ? "Opnieuw proberen" : "Bevestigen"}
            </button>
          </div>
        </div>
      ) : state && (
        <button type="button" aria-pressed={state.enabled} className={actionClass}
          disabled={!isWebSocketConnected || !(state.enabled ? state.canDisable : state.canEnable)}
          onClick={() => {
            setMessage("");
            setIntent({ matchId, enabled: !state.enabled, revision: state.revision, requestId: crypto.randomUUID() });
          }}>
          {state.enabled ? "Eerst beoordelen staat aan" : "Eerst beoordelen aanzetten"}
        </button>
      )}
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
    </div>
  );
}
