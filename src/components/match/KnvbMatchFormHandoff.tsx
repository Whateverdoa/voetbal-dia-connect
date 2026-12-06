"use client";

import { useState } from "react";
import { ArrowUpRight, Copy } from "lucide-react";

const sportlinkClubUrl = "https://club.sportlink.com/";
const wedstrijdzakenUrl = "https://sportlink-help.freshdesk.com/nl/support/solutions/articles/9000268574-wedstrijdzaken-app-download-inloggen";
const externalLinkClass = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50";
const kickoffFormatter = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Amsterdam",
});

interface HandoffMatch {
  sportlinkWedstrijdcode?: string | null;
  sportlinkWedstrijdnummer?: string | null;
  teamName: string;
  opponent: string;
  isHome: boolean;
  scheduledAt?: number | null;
  status: string;
  cancelledAt?: number | null;
  homeScore: number;
  awayScore: number;
}

export interface HandoffCard {
  id?: string;
  color: "yellow" | "red";
  side: "home" | "away";
  minute?: number;
  extraMinute?: number;
  playerLabel?: string;
}

export function KnvbMatchFormHandoff({
  audience,
  match,
  cards,
}: {
  audience: "admin" | "referee";
  match: HandoffMatch;
  cards?: readonly HandoffCard[];
}) {
  const [copyMessage, setCopyMessage] = useState("");
  const matchNumber = match.sportlinkWedstrijdnummer?.trim();
  if (!match.sportlinkWedstrijdcode && !matchNumber) return null;

  const homeTeam = match.isHome ? match.teamName : match.opponent;
  const awayTeam = match.isHome ? match.opponent : match.teamName;
  const isFinished = match.status === "finished" && match.cancelledAt == null;
  const isAdmin = audience === "admin";

  async function copyNumber(number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopyMessage("Wedstrijdnummer gekopieerd.");
    } catch {
      setCopyMessage("Selecteer het wedstrijdnummer om het handmatig te kopiëren.");
    }
  }

  return (
    <section aria-label="KNVB-wedstrijdformulier" className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="min-w-0">
        <h3 className="font-semibold text-slate-900">KNVB-wedstrijdformulier</h3>
        <p className="mt-1 wrap-anywhere text-sm text-slate-700">{homeTeam} – {awayTeam}</p>
        {match.scheduledAt != null && (
          <p className="text-sm text-slate-600">{kickoffFormatter.format(match.scheduledAt)}</p>
        )}
      </div>

      {matchNumber ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-1.5">
          <dl className="min-w-0">
            <dt className="text-xs text-slate-600">Wedstrijdnummer</dt>
            <dd className="select-text wrap-anywhere font-semibold tabular-nums text-slate-900">{matchNumber}</dd>
          </dl>
          <button
            type="button"
            aria-label="Kopieer wedstrijdnummer"
            onClick={() => void copyNumber(matchNumber)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
          >
            <Copy size={16} aria-hidden="true" /> Kopieer
          </button>
        </div>
      ) : (
        <p className="text-sm text-slate-600">Zoek de wedstrijd op team en datum.</p>
      )}
      {copyMessage && <p role="status" className="text-sm text-slate-700">{copyMessage}</p>}

      {isFinished && (
        <div className="space-y-2 border-t border-slate-200 pt-3 text-sm text-slate-700">
          <p>Eindstand in DIA Live <strong className="ml-1 tabular-nums text-slate-900">{match.homeScore} – {match.awayScore}</strong></p>
          {cards && (
            <div>
              <p className="font-medium text-slate-900">Kaarten geregistreerd in DIA Live</p>
              {cards.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {cards.map((card, index) => (
                    <li key={card.id ?? index} className="wrap-anywhere">
                      <span className="font-medium">{card.color === "yellow" ? "Geel" : "Rood"}</span>
                      {card.minute !== undefined && ` ${card.minute}${card.extraMinute ? `+${card.extraMinute}` : ""}′`}
                      {` · ${card.side === "home" ? homeTeam : awayTeam}`}
                      {card.playerLabel && ` · ${card.playerLabel}`}
                    </li>
                  ))}
                </ul>
              ) : <p>0 kaarten</p>}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {!isAdmin && (
            <a href={wedstrijdzakenUrl} target="_blank" rel="noopener noreferrer" className={externalLinkClass}>
              Naar KNVB Wedstrijdzaken
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          )}
          <a href={sportlinkClubUrl} target="_blank" rel="noopener noreferrer" className={externalLinkClass}>
            Open Sportlink Club
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className="text-sm text-slate-600">
          {isAdmin
            ? "Aanstellingen beheer je in Sportlink Club. Het formulier leg je vast in de Wedstrijdzaken-app."
            : "Open in de Wedstrijdzaken-app je programma, kies de wedstrijd en ga naar Digitaal wedstrijdformulier."}
        </p>
      </div>
    </section>
  );
}
