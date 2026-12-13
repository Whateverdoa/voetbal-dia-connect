"use client";

import type { Id } from "@/convex/_generated/dataModel";
import { TeamLogo } from "@/components/TeamLogo";
import { resolveLogoUrl } from "@/lib/logos";

type RefereeOpenMatchState = "direct" | "open" | "pending" | "declined" | "waiting" | "loading" | "unavailable";
const statusDetails = {
  pending: { title: "Te beoordelen", detail: "Je aanmelding is ontvangen en wacht op beoordeling." },
  declined: { title: "Aanmelding afgewezen", detail: "Je kunt je voor dit aftraptijdstip niet opnieuw aanmelden." },
  waiting: { title: "Aanmelden gesloten", detail: "Je kunt je op dit moment niet aanmelden." },
  loading: { title: "Status laden", detail: "Beschikbaarheid voor aanmelden of claimen wordt gecontroleerd." },
  unavailable: { title: "Status niet beschikbaar", detail: "Ververs de pagina om opnieuw te controleren." },
} as const;

function formatDate(timestamp?: number): string {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleString("nl-NL", {
    timeZone: "Europe/Amsterdam",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function RefereeOpenMatchCard({
  match,
  state,
  onAction,
  busy,
  disabled,
}: {
  match: {
    id: Id<"matches">;
    opponent: string;
    isHome: boolean;
    scheduledAt?: number;
    teamName: string;
    teamLogoUrl?: string;
    clubLogoUrl?: string;
    opponentLogoUrl?: string;
  };
  state: RefereeOpenMatchState;
  onAction: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  const homeName = match.isHome ? match.teamName : match.opponent;
  const awayName = match.isHome ? match.opponent : match.teamName;
  const dia = resolveLogoUrl(match.teamLogoUrl, match.clubLogoUrl);
  const opp = match.opponentLogoUrl ?? null;
  const action = state === "direct" || state === "open";
  const title = state === "direct" ? "Beschikbaar" : state === "open" ? "Aanmelding ter beoordeling" : statusDetails[state].title;

  return (
    <div className="rounded-xl bg-white shadow-md overflow-hidden">
      <div className="px-4 py-2 bg-dia-green-light text-xs font-semibold text-dia-black">
        {title} · {formatDate(match.scheduledAt)}
      </div>
      <div className="px-4 py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TeamLogo logoUrl={match.isHome ? dia : opp} teamName={homeName} size="sm" />
          <span className="text-sm font-semibold truncate">{homeName}</span>
        </div>
        <span className="text-gray-400 text-sm">vs</span>
        <div className="flex items-center gap-2 min-w-0 justify-end">
          <span className="text-sm font-semibold truncate text-right">{awayName}</span>
          <TeamLogo logoUrl={match.isHome ? opp : dia} teamName={awayName} size="sm" />
        </div>
      </div>
      {action ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className="w-full min-h-[48px] bg-dia-green text-white text-sm font-semibold disabled:opacity-60"
        >
          {state === "direct" ? (busy ? "Claimen…" : "Claim deze wedstrijd") : (busy ? "Aanmelden…" : "Aanmelden")}
        </button>
      ) : (
        <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">{statusDetails[state].detail}</p>
      )}
    </div>
  );
}
