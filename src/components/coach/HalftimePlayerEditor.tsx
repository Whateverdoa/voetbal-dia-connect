import { useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import type { MatchPlayer, SubstitutionPlanRow } from "@/components/match/types";
import { formatFieldLabel } from "@/lib/cards/formatCardName";
import { runProjection } from "@/lib/substitutions/projectSubstitutionPlan";

type Props = {
  row: SubstitutionPlanRow;
  players: MatchPlayer[];
  earlierRows: SubstitutionPlanRow[];
  busy: boolean;
  onSave: (playerOutId: Id<"players">, playerInId: Id<"players">) => void;
  onCancel: () => void;
};

export function HalftimePlayerEditor({ row, players, earlierRows, busy, onSave, onCancel }: Props) {
  const [outId, setOutId] = useState<string>(row.playerOutId);
  const [inId, setInId] = useState<string>(row.playerInId);
  const { onField, bench } = runProjection(players, earlierRows, () => true);
  const isPositionSwap = row.kind === "positionSwap";
  const incomingPool = isPositionSwap ? onField : bench;
  const outgoing = onField.find(player => player.playerId === outId);
  const incoming = incomingPool.find(player => player.playerId === inId);
  const changed = outId !== row.playerOutId || inId !== row.playerInId;

  return (
    <form className="mt-2 space-y-3" onSubmit={event => {
      event.preventDefault();
      if (outgoing && incoming && outId !== inId && !busy && changed) {
        onSave(outgoing.playerId, incoming.playerId);
      }
    }}>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          {isPositionSwap ? "Eerste veldspeler" : "Speler eruit"}
          <select value={outgoing?.playerId ?? ""} onChange={event => setOutId(event.target.value)} disabled={busy}
            className="mt-1 min-h-[44px] w-full rounded-lg border px-2">
            <option value="" disabled>Kies een veldspeler</option>
            {onField.map(player => <option key={player.playerId} value={player.playerId}>
              {formatFieldLabel(player.name, player.number)}
            </option>)}
          </select>
        </label>
        <label className="text-sm">
          {isPositionSwap ? "Tweede veldspeler" : "Speler erin"}
          <select value={incoming?.playerId ?? ""} onChange={event => setInId(event.target.value)} disabled={busy}
            className="mt-1 min-h-[44px] w-full rounded-lg border px-2">
            <option value="" disabled>Kies een speler</option>
            {incomingPool.map(player => <option key={player.playerId} value={player.playerId} disabled={player.playerId === outId}>
              {formatFieldLabel(player.name, player.number)}
            </option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !outgoing || !incoming || outId === inId || !changed}
          className="min-h-[44px] rounded-lg bg-dia-green px-3 font-semibold text-white disabled:opacity-50">
          Wijziging opslaan
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className="min-h-[44px] rounded-lg border px-3">
          Annuleren
        </button>
      </div>
    </form>
  );
}
