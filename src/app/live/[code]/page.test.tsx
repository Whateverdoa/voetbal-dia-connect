import { render, screen } from "@testing-library/react";
import { useConvexConnectionState, useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchData } from "@/components/live";
import LiveMatchPage from "./page";

vi.mock("next/navigation", () => ({ useParams: vi.fn() }));

vi.mock("@/components/live", async () => {
  const { LiveConnectionIndicator } = await import("@/components/live/LiveConnectionIndicator");
  return {
    LiveMatch: ({ match, isConnected }: { match: MatchData; isConnected: boolean }) => (
      <>
        <h1>{match.opponent}</h1>
        <p>{match.homeScore}–{match.awayScore}</p>
        <LiveConnectionIndicator isConnected={isConnected} />
      </>
    ),
  };
});

const match: MatchData = {
  id: "match-1",
  opponent: "RFC O13-2JM",
  isHome: true,
  status: "live",
  currentQuarter: 2,
  quarterCount: 2,
  homeScore: 0,
  awayScore: 0,
  showLineup: false,
  teamName: "DIA JO13-2",
  teamSlug: "jo13-2",
  clubName: "DIA",
  events: [],
  lineup: null,
};

const query = vi.mocked(useQuery);
const connectionState = vi.mocked(useConvexConnectionState);
const params = vi.mocked(useParams);

function setConnected(isWebSocketConnected: boolean) {
  connectionState.mockReturnValue({
    isWebSocketConnected,
    hasEverConnected: true,
    hasInflightRequests: false,
    timeOfOldestInflightRequest: null,
    connectionCount: 1,
    connectionRetries: 0,
    inflightMutations: 0,
    inflightActions: 0,
  });
}

describe("LiveMatchPage", () => {
  beforeEach(() => {
    params.mockReturnValue({ code: "s66yel" });
    query.mockReturnValue(undefined);
    setConnected(true);
  });

  it("shows loading until the current code has its first result", () => {
    render(<LiveMatchPage />);

    expect(screen.getByText("Wedstrijd laden...")).toBeVisible();
    expect(query).toHaveBeenCalledWith(expect.anything(), { code: "S66YEL" });
  });

  it("uses the actual connection state and keeps the live view mounted during reconnect", () => {
    query.mockReturnValue(match);
    const { rerender } = render(<LiveMatchPage />);
    const initialHeading = screen.getByRole("heading", { name: match.opponent });

    setConnected(false);
    rerender(<LiveMatchPage />);
    expect(screen.getByText("Verbinding verbroken")).toBeVisible();

    query.mockReturnValue(undefined);
    rerender(<LiveMatchPage />);
    expect(screen.getByRole("heading", { name: match.opponent })).toBe(initialHeading);
    expect(screen.queryByText("Wedstrijd laden...")).not.toBeInTheDocument();

    setConnected(true);
    query.mockReturnValue({ ...match, homeScore: 2 });
    rerender(<LiveMatchPage />);
    expect(screen.getByRole("heading", { name: match.opponent })).toBe(initialHeading);
    expect(screen.getByText("2–0")).toBeVisible();
    expect(screen.getByText("Live verbinding actief")).toBeVisible();
  });

  it("does not revive a match after a definitive not-found result", () => {
    query.mockReturnValue(match);
    const { rerender } = render(<LiveMatchPage />);

    query.mockReturnValue(null);
    rerender(<LiveMatchPage />);
    expect(screen.getByRole("heading", { name: "Wedstrijd niet gevonden" })).toBeVisible();

    query.mockReturnValue(undefined);
    rerender(<LiveMatchPage />);
    expect(screen.getByRole("heading", { name: "Wedstrijd niet gevonden" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: match.opponent })).not.toBeInTheDocument();
  });

  it("never shows the previous match while another code loads", () => {
    query.mockReturnValue(match);
    const { rerender } = render(<LiveMatchPage />);

    params.mockReturnValue({ code: "2ntxt7" });
    query.mockReturnValue(undefined);
    rerender(<LiveMatchPage />);

    expect(screen.queryByRole("heading", { name: match.opponent })).not.toBeInTheDocument();
    expect(screen.getByText("Wedstrijd laden...")).toBeVisible();
    expect(query).toHaveBeenLastCalledWith(expect.anything(), { code: "2NTXT7" });
  });
});
