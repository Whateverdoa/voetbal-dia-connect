import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScoreDisplay } from "./ScoreDisplay";

describe("coach scoreboard period label", () => {
  it.each([
    { currentQuarter: 1, quarterCount: 2, label: "Eerste helft" },
    { currentQuarter: 2, quarterCount: 2, label: "Tweede helft" },
    { currentQuarter: 3, quarterCount: 4, label: "Kwart 3" },
  ])("shows $label", ({ currentQuarter, quarterCount, label }) => {
    render(
      <ScoreDisplay
        status="live"
        currentQuarter={currentQuarter}
        quarterCount={quarterCount}
        homeScore={2}
        awayScore={1}
        teamName="Thuisspelers"
        opponent="Uitspelers"
        publicCode="TEST12"
        isHome
      />,
    );

    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByText("2 - 1")).toBeVisible();
  });
});
