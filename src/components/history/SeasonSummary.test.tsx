import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PublicGoalEvent } from "@/lib/publicGoalContributions";
import { HistoryMatchCard, type HistoryMatch } from "./HistoryMatchCard";
import { SeasonSummary } from "./SeasonSummary";

type Player = readonly [id: string, name: string];

const sam = ["sam-1", "Sam van Mars"] as const;
const otherSam = ["sam-2", "Sam van Saturnus"] as const;
const ravi = ["ravi-1", "Ravi van Venus"] as const;
const otherRavi = ["ravi-2", "Ravi van Jupiter"] as const;
const noa = ["noa", "Noa van Neptunus"] as const;
const jules = ["jules", "Jules van Mercurius"] as const;

function goal(
  scorer: Player | null,
  assistant: Player | null = null,
  flags: Partial<Pick<PublicGoalEvent, "isOpponentGoal" | "isOwnGoal">> = {}
): PublicGoalEvent {
  return {
    playerId: scorer?.[0] ?? null,
    playerName: scorer?.[1] ?? null,
    relatedPlayerId: assistant?.[0] ?? null,
    relatedPlayerName: assistant?.[1] ?? null,
    isOpponentGoal: false,
    isOwnGoal: false,
    ...flags,
  };
}

describe("SeasonSummary", () => {
  it("shows uncapped first-name lists for scorers and assists, with totals by player", () => {
    const matches: HistoryMatch[] = [
      {
        id: "match-1",
        opponent: "Testteam",
        isHome: true,
        homeScore: 5,
        awayScore: 2,
        goalEvents: [
          goal(sam, ravi),
          goal(["daan", "Daan van Europa"], noa),
          goal(jules),
          goal(null, ravi),
          goal(noa, jules, { isOpponentGoal: true }),
          goal(noa, jules, { isOwnGoal: true }),
          goal(sam, otherRavi),
        ],
      },
      {
        id: "match-2",
        opponent: "Testclub",
        isHome: false,
        homeScore: 1,
        awayScore: 3,
        goalEvents: [goal(sam, ravi), goal(["mika", "Mika van Pluto"], noa), goal(otherSam, jules)],
      },
    ];

    render(<>
      <SeasonSummary matches={matches} />
      <HistoryMatchCard match={matches[0]} />
    </>);

    const scorers = within(screen.getByRole("region", { name: "Doelpuntenmakers" }));
    expect(scorers.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Sam3 doelpunten", "Daan1 doelpunt", "Jules1 doelpunt", "Mika1 doelpunt", "Sam1 doelpunt",
    ]);

    const assists = within(screen.getByRole("region", { name: "Assists" }));
    expect(assists.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Ravi3 assists", "Noa2 assists", "Jules1 assist", "Ravi1 assist",
    ]);

    expect(screen.getByText("8 - 3")).toBeInTheDocument();
    expect(screen.getByText("⚽ Sam (2x), Daan, Jules")).toBeInTheDocument();
    expect(screen.queryByText(/van (Mars|Saturnus|Venus|Jupiter|Neptunus|Mercurius|Europa|Pluto)/)).not.toBeInTheDocument();
  });

  it("shows when no assist data is available", () => {
    render(<SeasonSummary matches={[{ isHome: true, homeScore: 1, awayScore: 0, goalEvents: [goal(sam)] }]} />);

    const assists = within(screen.getByRole("region", { name: "Assists" }));
    expect(assists.getByText("Geen assists beschikbaar.")).toBeInTheDocument();
  });
});
