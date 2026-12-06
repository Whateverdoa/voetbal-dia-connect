import { render, screen, within } from "@testing-library/react";
import { useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/convex/_generated/api";
import RefereeMatchPage from "./page";

vi.mock("next/navigation", () => ({ useParams: vi.fn() }));

const query = vi.mocked(useQuery);

describe("RefereeMatchPage wedstrijdformulier", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useParams).mockReturnValue({ id: "match-1" });
  });

  it("uses the current referee match for the DIA Live score and cards after the final whistle", () => {
    query.mockReturnValue({
      id: "match-1",
      teamName: "DIA JO13-2",
      opponent: "Testclub",
      isHome: false,
      status: "finished",
      currentQuarter: 2,
      quarterCount: 2,
      homeScore: 2,
      awayScore: 3,
      diaPlayers: [],
      sportlinkWedstrijdcode: "8654321",
      sportlinkWedstrijdnummer: "8654321",
      events: [
        { _id: "goal-1", type: "goal", quarter: 1, timestamp: 0 },
        { _id: "card-1", type: "yellow_card", isOpponentCard: true, displayMinute: 60, displayExtraMinute: 2, playerName: "#8", quarter: 2, timestamp: 0 },
        { _id: "card-2", type: "red_card", displayMinute: 59, quarter: 2, timestamp: 0 },
      ],
    } as never);

    render(<RefereeMatchPage />);

    expect(query).toHaveBeenCalledWith(api.matches.getForReferee, { matchId: "match-1" });
    const form = within(screen.getByRole("region", { name: "KNVB-wedstrijdformulier" }));
    expect(form.getByText("8654321")).toBeVisible();
    expect(form.getByText(/Eindstand in DIA Live/)).toHaveTextContent("2 – 3");
    expect(form.getByText(/60\+2′ · Testclub · #8/)).toBeVisible();
    expect(form.getByText(/59′ · DIA JO13-2/)).toBeVisible();
    expect(form.getAllByRole("listitem")).toHaveLength(2);
    expect(form.getByRole("link", { name: /Wedstrijdzaken/ })).toBeVisible();
  });

  it("does not show the handoff when the authorized query returns no match", () => {
    query.mockReturnValue(null);

    render(<RefereeMatchPage />);

    expect(screen.getByText(/Wedstrijd niet gevonden of je hebt geen toegang/)).toBeVisible();
    expect(screen.queryByRole("region", { name: "KNVB-wedstrijdformulier" })).not.toBeInTheDocument();
  });
});
