import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import type { MatchPlayer, SubstitutionPlanRow } from "@/components/match/types";
import { HalftimePlanPanel } from "./HalftimePlanPanel";

const bank: SubstitutionPlanRow = {
  _id: "bank" as Id<"substitutionPlans">,
  matchId: "match" as Id<"matches">,
  sequence: 0,
  kind: "substitution",
  status: "pending",
  targetMinute: 30,
  playerOutId: "sem" as Id<"players">,
  playerInId: "max" as Id<"players">,
  outName: "Sem",
  outNumber: 15,
  inName: "Max",
  inNumber: 18,
  createdAt: 0,
  updatedAt: 0,
};
const match = {
  _id: bank.matchId,
  status: "halftime" as const,
  currentQuarter: 2,
  quarterCount: 2,
  substitutionPlans: [bank],
  players: [
    { name: "Sem", number: 15, onField: true },
    { name: "Max", number: 18, onField: false },
    { name: "Jody", number: 2, onField: false },
    { name: "Lucas", number: 7, onField: false, injured: true },
  ].map((player): MatchPlayer => ({
    ...player, matchPlayerId: player.name as Id<"matchPlayers">,
    playerId: player.name.toLowerCase() as Id<"players">, isKeeper: false,
  })),
};

describe("HalftimePlanPanel", () => {
  it("shows pending bank and position changes in the break and opens the editable plan", () => {
    const swap: SubstitutionPlanRow = {
      ...bank, _id: "swap" as Id<"substitutionPlans">, sequence: 1, kind: "positionSwap",
      targetMinute: undefined, targetQuarter: 2, playerOutId: "krijn" as Id<"players">,
      outName: "Krijn", outNumber: 10,
    };
    const onEdit = vi.fn();
    render(<HalftimePlanPanel match={{ ...match, substitutionPlans: [
      bank, swap, { ...bank, status: "skipped" }, { ...bank, targetMinute: 45 },
    ] }} canEdit onEdit={onEdit} />);
    const panel = screen.getByRole("region", { name: "Rustwissels" });
    const rows = within(panel).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Sem 15 eruit · Max 18 erin");
    expect(rows[1]).toHaveTextContent("Krijn 10 en Max 18 ruilen van positie");
    fireEvent.click(within(panel).getByRole("link", { name: "Wisselplan aanpassen" }));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it("keeps a pending row visible for review after restart, then removes it when resolved", () => {
    const liveMatch = { ...match, status: "live" as const };
    const { rerender } = render(<HalftimePlanPanel match={liveMatch} canEdit={false} onEdit={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Openstaande rustwissels" })).toBeVisible();
    expect(screen.queryByRole("link")).toBeNull();
    rerender(<HalftimePlanPanel match={{ ...liveMatch, substitutionPlans: [{ ...bank, status: "executed" }] }} canEdit={false} onEdit={vi.fn()} />);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("edits a pending row in place without executing it or changing its timing", async () => {
    const update = vi.fn().mockResolvedValue(undefined);
    const execute = vi.fn();
    vi.mocked(useMutation).mockImplementation(ref => Object.assign(
      ref === api.substitutionPlans.updatePlanItem ? update : execute,
      { withOptimisticUpdate: vi.fn() },
    ));
    render(<HalftimePlanPanel match={match} canEdit onEdit={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Spelers wijzigen" }));
    const incoming = screen.getByRole("combobox", { name: "Speler erin" });
    expect(within(incoming).queryByRole("option", { name: "Lucas 7" })).toBeNull();
    fireEvent.change(incoming, { target: { value: "jody" } });
    fireEvent.click(screen.getByRole("button", { name: "Wijziging opslaan" }));
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    expect(update).toHaveBeenCalledWith({ planId: bank._id, playerOutId: "sem", playerInId: "jody" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("offers a player who enters earlier in the break for a subsequent position swap", () => {
    const swap: SubstitutionPlanRow = {
      ...bank, _id: "swap" as Id<"substitutionPlans">, sequence: 1, kind: "positionSwap",
      playerOutId: "max" as Id<"players">, outName: "Max", outNumber: 18,
      playerInId: "luuk" as Id<"players">, inName: "Luuk", inNumber: 4,
    };
    const luuk: MatchPlayer = {
      ...match.players[0], matchPlayerId: "luuk-mp" as Id<"matchPlayers">,
      playerId: "luuk" as Id<"players">, name: "Luuk", number: 4,
    };
    render(<HalftimePlanPanel match={{ ...match, players: [...match.players, luuk], substitutionPlans: [bank, swap] }}
      canEdit onEdit={vi.fn()} />);
    const secondRow = screen.getAllByRole("listitem")[1];
    fireEvent.click(within(secondRow).getByRole("button", { name: "Spelers wijzigen" }));
    const picker = screen.getByRole("combobox", { name: "Eerste veldspeler" });
    expect(picker).toHaveValue("max");
    expect(within(picker).getByRole("option", { name: "Luuk 4" })).toBeVisible();
    expect(within(picker).queryByRole("option", { name: "Sem 15" })).toBeNull();
  });

  it.each([{ isKeeper: true }, { fieldSlotIndex: 0 }])("identifies manual keeper changes before kickoff", flags => {
    const players = match.players.map(player =>
      player.playerId === bank.playerOutId ? { ...player, ...flags } : player
    );
    const following: SubstitutionPlanRow = {
      ...bank, _id: "following" as Id<"substitutionPlans">, sequence: 1,
      playerOutId: "max" as Id<"players">, playerInId: "jody" as Id<"players">,
      outName: "Max", outNumber: 18, inName: "Jody", inNumber: 2,
    };
    render(<HalftimePlanPanel match={{ ...match, players, substitutionPlans: [bank, following] }}
      canEdit onEdit={vi.fn()} />);
    const [keeperRow, fieldRow] = screen.getAllByRole("listitem");
    expect(keeperRow).toHaveTextContent("wijs de nieuwe keeper handmatig aan");
    expect(fieldRow).not.toHaveTextContent("keeper");
    fireEvent.click(within(fieldRow).getByRole("button", { name: "Spelers wijzigen" }));
    const outgoing = screen.getByRole("combobox", { name: "Speler eruit" });
    expect(within(outgoing).queryByRole("option", { name: "Max 18" })).toBeNull();
  });

  it("can skip a rustwissel from the pitch-side screen", async () => {
    const skip = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useMutation).mockImplementation(ref => Object.assign(
      ref === api.substitutionPlans.skipPlanItem ? skip : vi.fn(),
      { withOptimisticUpdate: vi.fn() },
    ));
    render(<HalftimePlanPanel match={match} canEdit onEdit={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Overslaan" }));
    await waitFor(() => expect(skip).toHaveBeenCalledWith({ planId: bank._id }));
  });

  it.each([2, 4])("shows the halftime queue for the official clock in a %i-period match", quarterCount => {
    const finishedPeriod = quarterCount / 2;
    const officialMatch = { ...match, quarterCount, currentQuarter: finishedPeriod,
      officialPolicyVersion: 1, substitutionPlans: [{ ...bank, targetMinute: undefined, targetQuarter: finishedPeriod + 1 }] };
    const { rerender } = render(<HalftimePlanPanel match={officialMatch} canEdit onEdit={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Rustwissels" })).toBeVisible();
    rerender(<HalftimePlanPanel match={{ ...officialMatch, status: "live" }} canEdit onEdit={vi.fn()} />);
    expect(screen.queryByRole("region")).toBeNull();
    rerender(<HalftimePlanPanel match={{ ...officialMatch, currentQuarter: finishedPeriod + 1, status: "live" }}
      canEdit onEdit={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Openstaande rustwissels" })).toBeVisible();
  });

  it("only shows the central break or the following live period", () => {
    const { rerender } = render(<HalftimePlanPanel match={{ ...match, currentQuarter: 2, quarterCount: 4 }} canEdit onEdit={vi.fn()} />);
    expect(screen.queryByRole("region")).toBeNull();
    rerender(<HalftimePlanPanel match={{ ...match, currentQuarter: 3, quarterCount: 4 }} canEdit onEdit={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Rustwissels" })).toBeVisible();
    rerender(<HalftimePlanPanel match={{ ...match, status: "finished" }} canEdit onEdit={vi.fn()} />);
    expect(screen.queryByRole("region")).toBeNull();
  });
});
