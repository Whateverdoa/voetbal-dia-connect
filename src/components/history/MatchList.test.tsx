import { render, screen } from "@testing-library/react";
import { useQuery } from "convex/react";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import type { HistoryMatch } from "./HistoryMatchCard";
import { MatchList } from "./MatchList";

const baseMatch = { isHome: true, homeScore: 2, awayScore: 1, scorers: [] };

describe("MatchList", () => {
  it("shows the most recently played match first and undated matches last", () => {
    const matches: readonly HistoryMatch[] = Object.freeze([
      { ...baseMatch, id: "unknown", opponent: "Zonder datum" },
      { ...baseMatch, id: "older", opponent: "Oudste", scheduledAt: Date.UTC(2026, 8, 5, 10), finishedAt: Date.UTC(2026, 8, 19, 12) },
      { ...baseMatch, id: "latest", opponent: "Laatste", scheduledAt: Date.UTC(2026, 8, 19, 10) },
      { ...baseMatch, id: "middle", opponent: "Daartussen", finishedAt: Date.UTC(2026, 8, 12, 12) },
    ]);
    vi.mocked(useQuery).mockReturnValue(matches);

    render(<MatchList teamId={"team" as Id<"teams">} seasonKey="2026-2027" />);

    expect(screen.getAllByText(/^vs /).map((match) => match.textContent)).toEqual([
      "vs Laatste", "vs Daartussen", "vs Oudste", "vs Zonder datum",
    ]);
    expect(screen.getByText(/12 sep/)).toBeInTheDocument();
  });
});
