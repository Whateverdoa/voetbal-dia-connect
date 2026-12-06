import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TimelineSection } from "./TimelineSection";
import type { MatchEvent } from "./types";

function buildEvent(overrides: Partial<MatchEvent> = {}): MatchEvent {
  return {
    type: "goal",
    quarter: 1,
    timestamp: new Date("2026-02-20T10:15:00.000Z").getTime(),
    ...overrides,
  };
}

describe("TimelineSection", () => {
  it.each([
    { quarterCount: 2, nextStart: "Tweede helft gestart", firstEnd: "Einde eerste helft" },
    { quarterCount: 4, nextStart: "Kwart 2 gestart", firstEnd: "Einde kwart 1" },
  ])("describes period changes for the $quarterCount-period format", ({ quarterCount, nextStart, firstEnd }) => {
    render(
      <TimelineSection
        teamName="Testteam"
        opponentName="Testclub"
        isScheduled={false}
        quarterCount={quarterCount}
        events={[
          buildEvent({ type: "quarter_start", _id: "start-1" }),
          buildEvent({ type: "quarter_end", _id: "end-1" }),
          buildEvent({ type: "quarter_start", quarter: 2, _id: "start-2" }),
        ]}
      />
    );

    expect(screen.getByText("Wedstrijd gestart")).toBeInTheDocument();
    expect(screen.getByText(firstEnd)).toBeInTheDocument();
    expect(screen.getByText(nextStart)).toBeInTheDocument();
  });

  it("shows game minute and wall-clock for public timeline", () => {
    render(
      <TimelineSection
        teamName="DIA JO12-1"
        opponentName="SCO JO12-2"
        isScheduled={false}
        quarterCount={4}
        events={[buildEvent({ displayMinute: 23 })]}
      />
    );

    expect(screen.getByText("23'")).toBeInTheDocument();
    expect(screen.getByText(/\d{2}:\d{2}/)).toBeInTheDocument();
  });

  it("shows 60+X notation when added time exists", () => {
    render(
      <TimelineSection
        teamName="DIA JO12-1"
        opponentName="SCO JO12-2"
        isScheduled={false}
        quarterCount={4}
        events={[buildEvent({ displayMinute: 60, displayExtraMinute: 2 })]}
      />
    );

    expect(screen.getByText("60+2'")).toBeInTheDocument();
  });

  it("renders substitution events in public timeline", () => {
    render(
      <TimelineSection
        teamName="DIA JO12-1"
        opponentName="SCO JO12-2"
        isScheduled={false}
        quarterCount={4}
        events={[
          buildEvent({
            type: "sub_out",
            playerName: "Jens",
            relatedPlayerName: "Lars",
          }),
        ]}
      />
    );

    expect(
      screen.getByText("Wissel: Jens eruit, Lars erin")
    ).toBeInTheDocument();
  });

  it("shows an own goal credited to the other team", () => {
    render(
      <TimelineSection
        teamName="DIA JO12-1"
        opponentName="SCO JO12-2"
        isScheduled={false}
        quarterCount={4}
        events={[
          buildEvent({
            type: "goal",
            isOwnGoal: true,
            isOpponentGoal: false,
          }),
        ]}
      />,
    );

    expect(
      screen.getByText("Eigen doelpunt SCO JO12-2 · telt voor DIA JO12-1"),
    ).toBeInTheDocument();
  });

  it("shows scoring team name for opponent goals", () => {
    render(
      <TimelineSection
        teamName="DIA JO12-1"
        opponentName="SCO JO12-2"
        isScheduled={false}
        quarterCount={4}
        events={[buildEvent({ type: "goal", isOpponentGoal: true })]}
      />
    );

    expect(screen.getByText("Doelpunt SCO JO12-2")).toBeInTheDocument();
  });

  it("shows hoekschop on a team goal", () => {
    render(
      <TimelineSection
        teamName="DIA JO13-2"
        opponentName="TSC O13-2"
        isScheduled={false}
        quarterCount={4}
        events={[
          buildEvent({
            type: "goal",
            playerName: "Jip",
            assistKind: "corner",
          }),
        ]}
      />
    );

    expect(
      screen.getByText("Doelpunt Jip (DIA JO13-2) · Hoekschop")
    ).toBeInTheDocument();
  });
});
