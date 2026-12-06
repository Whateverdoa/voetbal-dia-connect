import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KnvbMatchFormHandoff } from "./KnvbMatchFormHandoff";

const match = {
  sportlinkWedstrijdcode: "1122334455",
  sportlinkWedstrijdnummer: "123456",
  teamName: "DIA O15-2",
  opponent: "Baronie O15-2",
  isHome: false,
  status: "finished",
  homeScore: 3,
  awayScore: 2,
};

describe("KnvbMatchFormHandoff", () => {
  it("copies the official number and opens the official club site for Admin", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      render(<KnvbMatchFormHandoff audience="admin" match={match} />);

      fireEvent.click(screen.getByRole("button", { name: "Kopieer wedstrijdnummer" }));

      expect(writeText).toHaveBeenCalledWith("123456");
      expect(await screen.findByRole("status")).toHaveTextContent("Wedstrijdnummer gekopieerd");
      expect(screen.getByRole("link", { name: "Open Sportlink Club" })).toHaveAttribute("href", "https://club.sportlink.com/");
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("keeps home and away from the fixture and labels the score and cards as DIA Live data", () => {
    render(<KnvbMatchFormHandoff audience="referee" match={match} cards={[
      { color: "yellow", side: "away", minute: 61, extraMinute: 2, playerLabel: "Voorbeeldspeler" },
    ]} />);

    expect(screen.getByText("Baronie O15-2 – DIA O15-2")).toBeInTheDocument();
    expect(screen.getByText(/Eindstand in DIA Live/)).toHaveTextContent("3 – 2");
    expect(screen.getByRole("listitem")).toHaveTextContent("Geel 61+2′ · DIA O15-2 · Voorbeeldspeler");
    expect(screen.getByRole("link", { name: "Naar KNVB Wedstrijdzaken" })).toHaveAttribute("href", expect.stringContaining("9000268574"));
    const sportlink = screen.getByRole("link", { name: "Open Sportlink Club" });
    expect(sportlink).toHaveAttribute("href", "https://club.sportlink.com/");
    expect(sportlink).toHaveAttribute("target", "_blank");
  });

  it("lets users find an older fixture without presenting its technical code as a match number", () => {
    render(<KnvbMatchFormHandoff audience="admin" match={{ ...match, sportlinkWedstrijdnummer: undefined }} />);

    expect(screen.getByText("Zoek de wedstrijd op team en datum.")).toBeInTheDocument();
    expect(screen.queryByText("1122334455")).toBeNull();
    expect(screen.queryByRole("button", { name: "Kopieer wedstrijdnummer" })).toBeNull();
  });

  it("omits the played summary for cancelled fixtures and hides the handoff for a local-only match", () => {
    const { rerender } = render(<KnvbMatchFormHandoff audience="admin" match={{ ...match, cancelledAt: 1 }} />);
    expect(screen.queryByText(/Eindstand in DIA Live/)).toBeNull();

    rerender(<KnvbMatchFormHandoff audience="admin" match={{ ...match, sportlinkWedstrijdcode: undefined, sportlinkWedstrijdnummer: undefined }} />);
    expect(screen.queryByRole("region", { name: "KNVB-wedstrijdformulier" })).toBeNull();
  });
});
