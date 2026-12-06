import { useState } from "react";
import { isHalftimePlanRow } from "@/convex/lib/halftimePlan";
import type { Match, SubstitutionPlanRow } from "@/components/match/types";
import { formatFieldLabel } from "@/lib/cards/formatCardName";
import { useSubstitutionPlanActions } from "@/hooks/useSubstitutionPlanActions";
import { HalftimePlayerEditor } from "./HalftimePlayerEditor";

type HalftimePlanMatch = Pick<Match,
  "_id" | "status" | "currentQuarter" | "quarterCount" | "regulationDurationMinutes" | "substitutionPlans" | "players" | "officialPolicyVersion"
>;

export function HalftimePlanPanel({ match, canEdit, onEdit }: {
  match: HalftimePlanMatch;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const [editing, setEditing] = useState<SubstitutionPlanRow["_id"] | null>(null);
  const actions = useSubstitutionPlanActions(match._id);
  const inBreak = match.status === "halftime";
  if (!inBreak && match.status !== "live") return null;
  // The official clock advances the period on restart. The coach clock advances it on entering the break.
  const period = inBreak && match.officialPolicyVersion != null
    ? { ...match, currentQuarter: match.currentQuarter + 1 }
    : match;
  const rows = match.substitutionPlans?.filter(row => isHalftimePlanRow(period, row));
  if (!rows?.length) return null;
  const keeperIds = new Set(match.players
    .filter(player => player.isKeeper || (player.onField && player.fieldSlotIndex === 0))
    .map(player => player.playerId));
  const needsKeeperChoice = (row: SubstitutionPlanRow) =>
    keeperIds.has(row.playerOutId) || keeperIds.has(row.playerInId);

  return (
    <section aria-labelledby="rustwissels-titel" className="space-y-3 rounded-xl bg-white p-4 shadow-md">
      <h2 id="rustwissels-titel" className="text-lg font-bold">
        {inBreak ? "Rustwissels" : "Openstaande rustwissels"}
      </h2>
      <p className="text-sm text-gray-700">
        {inBreak
          ? "Bij de start van de tweede helft voert DIA Live de rustwissels automatisch uit. Een wissel die niet past bij de opstelling blijft open."
          : "De tweede helft is begonnen. Controleer deze wissels in het wisselplan."}
      </p>
      <ul className="divide-y divide-gray-200 text-sm">
        {rows.map((row, index) => {
          const out = formatFieldLabel(row.outName ?? "", row.outNumber) || "Onbekende speler";
          const incoming = formatFieldLabel(row.inName ?? "", row.inNumber) || "Onbekende speler";
          return (
            <li key={row._id} className="py-2">
              {row.kind === "positionSwap"
                ? <><strong>{out}</strong> en <strong>{incoming}</strong> ruilen van positie</>
                : <><strong>{out}</strong> eruit · <strong>{incoming}</strong> erin</>}
              {inBreak && needsKeeperChoice(row) && (
                <p className="mt-1 text-sm font-medium text-amber-800">Keeperwissel · wijs de nieuwe keeper handmatig aan.</p>
              )}
              {inBreak && canEdit && (editing === row._id ? (
                <HalftimePlayerEditor key={`${row.playerOutId}-${row.playerInId}`} row={row} players={match.players}
                  earlierRows={rows.slice(0, index).filter(earlier => !needsKeeperChoice(earlier))}
                  busy={actions.busy !== null}
                  onCancel={() => setEditing(null)}
                  onSave={async (outId, inId) => {
                    if (await actions.updatePlayers(row._id, outId, inId)) setEditing(null);
                  }}
                />
              ) : (
                <div className="mt-1 flex flex-wrap gap-2">
                  <button type="button" disabled={actions.busy !== null} onClick={() => setEditing(row._id)}
                    className="min-h-[44px] rounded-lg border px-3 font-semibold">Spelers wijzigen</button>
                  <button type="button" disabled={actions.busy !== null} onClick={() => void actions.skip(row._id)}
                    className="min-h-[44px] rounded-lg border px-3">Overslaan</button>
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      {actions.error && <p role="alert" className="text-sm text-red-700">{actions.error}</p>}
      {canEdit && (
        <a href="#wedstrijd-onderdelen" onClick={onEdit} className="inline-flex min-h-[44px] items-center rounded-lg border border-dia-green px-3 text-sm font-semibold text-dia-green">
          Wisselplan aanpassen
        </a>
      )}
    </section>
  );
}
