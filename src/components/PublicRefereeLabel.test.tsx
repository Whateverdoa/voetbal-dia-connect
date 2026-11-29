import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LiveMatch } from "@/components/live/LiveMatch";
import type { MatchData } from "@/components/live/types";
import { MatchBrowserCard } from "@/components/MatchBrowserCard";

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: null }),
}));

const match: MatchData = {
  id: "fixture",
  opponent: "Testtegenstander",
  isHome: true,
  status: "scheduled",
  currentQuarter: 1,
  quarterCount: 2,
  homeScore: 0,
  awayScore: 0,
  showLineup: false,
  teamName: "TEST Sandbox",
  teamSlug: "",
  clubName: "DIA",
  events: [],
  lineup: null,
};

describe.each([
  {
    surface: "livepagina",
    renderMatch: (data: MatchData) => render(<LiveMatch match={data} code="TEST01" isConnected />),
  },
  {
    surface: "wedstrijdkaart",
    renderMatch: (data: MatchData) =>
      render(<MatchBrowserCard match={{ ...data, _id: data.id, publicCode: "TEST01" }} />),
  },
])("$surface", ({ renderMatch }) => {
  it.each([false, undefined])("toont niets zonder bevestigde toewijzing (%s)", (refereeAssigned) => {
    renderMatch({ ...match, refereeAssigned, refereePublicName: "Niet tonen" });

    expect(screen.queryByText(/scheidsrechter/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Niet tonen")).not.toBeInTheDocument();
  });

  it.each([null, "", " "])("toont anoniem bij toewijzing zonder openbare naam (%j)", (refereePublicName) => {
    renderMatch({ ...match, refereeAssigned: true, refereePublicName });

    expect(screen.getByText("Scheidsrechter: anoniem")).toBeInTheDocument();
  });

  it("toont de openbare naam bij toewijzing", () => {
    renderMatch({ ...match, refereeAssigned: true, refereePublicName: " Testscheidsrechter " });

    expect(screen.getByText("Scheidsrechter: Testscheidsrechter")).toBeInTheDocument();
  });
});
