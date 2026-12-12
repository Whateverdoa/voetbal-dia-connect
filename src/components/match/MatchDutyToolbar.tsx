"use client";

import { useId, useRef, useState } from "react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { matchDutyApi } from "@/lib/matchDutyApi";
import type { Id } from "@/convex/_generated/dataModel";

const holderLabels = {
  reporter: "Reporter",
  coach: "Coach",
  referee: "Scheidsrechter",
};

type MatchDutyToolbarProps = {
  matchId: Id<"matches">;
  role: "coach" | "referee";
};

export function MatchDutyToolbar({ matchId, role }: MatchDutyToolbarProps) {
  const duty = useQuery(matchDutyApi.get, { matchId });
  const claim = useMutation(matchDutyApi.claim);
  const release = useMutation(matchDutyApi.release);
  const { isWebSocketConnected } = useConvexConnectionState();
  const titleId = useId();
  const inFlight = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [acknowledgedVersion, setAcknowledgedVersion] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (duty && !duty.managed) return null;

  const canRelease = !!(duty?.canRelease && duty.isHolder && duty.holder === role);
  const canClaim = role === "coach" ? !!duty?.canClaimCoach : !!duty?.canClaimReferee;
  const isPending = isSubmitting || (acknowledgedVersion !== null && (duty?.version ?? 0) < acknowledgedVersion);
  const action = canRelease ? "Bediening vrijgeven" : "Bediening overnemen";
  const isClosed = duty?.status === "finished" || duty?.cancelledAt != null;

  async function handleAction() {
    if (!duty || isPending || inFlight.current || !isWebSocketConnected || (!canRelease && !canClaim)) return;
    inFlight.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      const request = { matchId, expectedVersion: duty.version };
      const version = canRelease ? await release(request) : await claim({ ...request, role });
      setAcknowledgedVersion(version);
    } catch (reason) {
      setError(reason instanceof ConvexError && typeof reason.data === "string"
        ? reason.data
        : "Bediening wijzigen is niet gelukt. Controleer je verbinding en probeer opnieuw.");
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id={titleId} className="text-sm font-semibold text-slate-900">Wedstrijdbediening</h2>
          <p role="status" className="text-sm text-slate-700">
            {duty === undefined ? "Bediening laden…" : duty === null ? "Bediening is niet beschikbaar voor dit account."
              : isClosed ? "De bediening is gesloten."
              : canRelease ? "Jij bedient de wedstrijd."
              : duty.holder ? `${holderLabels[duty.holder]} bedient de wedstrijd.` : "De bediening is vrij."}
          </p>
        </div>
        {canRelease || canClaim ? (
          <button type="button" onClick={handleAction} disabled={isPending || !isWebSocketConnected}
            className="min-h-11 rounded-lg bg-dia-green px-3 text-sm font-semibold text-white hover:bg-dia-green-dark disabled:opacity-60">
            {isPending ? "Even wachten…" : action}
          </button>
        ) : null}
      </div>
      {!isWebSocketConnected && (canRelease || canClaim) ? <p className="text-sm text-slate-700">Verbinding herstellen…</p> : null}
      {error ? <p role="alert" className="text-sm text-red-800">{error}</p> : null}
    </section>
  );
}
