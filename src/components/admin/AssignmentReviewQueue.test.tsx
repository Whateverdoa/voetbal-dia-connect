import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useConvexConnectionState, useMutation, useQueries, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { refereeAvailabilityApi } from "@/lib/referee/availabilityApi";
import { refereeReviewApi, type RefereeReviewItem } from "@/lib/referee/reviewApi";
import { AssignmentReviewMode } from "./AssignmentReviewMode";
import { AssignmentReviewQueue } from "./AssignmentReviewQueue";

const matchId = "match-review" as Id<"matches">;
const candidateId = "referee-review" as Id<"referees">;
const scheduledAt = Date.UTC(2026, 11, 18, 23, 30);
const savedDate = "2026-12-19";
const row: RefereeReviewItem = { matchId, teamName: "DIA JO12-1", opponent: "Proefclub", isHome: true,
  scheduledAt, status: "pending", revision: "pending-1", candidate: { refereeId: candidateId, name: "Proefscheidsrechter" } };

const decide = vi.fn();
const setMode = vi.fn();
let rows: RefereeReviewItem[];
let availability: FunctionReturnType<typeof refereeAvailabilityApi.adminMatch> | Error | undefined;
let connected: boolean;

describe("Te beoordelen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    decide.mockReset().mockResolvedValue({ deduped: false });
    setMode.mockReset().mockResolvedValue({ deduped: false });
    rows = [row];
    availability = undefined;
    connected = true;
    vi.mocked(useConvexConnectionState).mockImplementation(() => ({
      hasInflightRequests: false, isWebSocketConnected: connected, timeOfOldestInflightRequest: null,
      hasEverConnected: true, connectionCount: 1, connectionRetries: 0, inflightMutations: 0, inflightActions: 0,
    }));
    vi.mocked(useQueries).mockImplementation((requests) => {
      if (requests.queue?.query === refereeReviewApi.getAdminQueue) return { queue: rows };
      if (requests.availability?.query === refereeAvailabilityApi.adminMatch) return { availability };
      if (requests.mode?.query === refereeReviewApi.getAdminMode) {
        return { mode: { enabled: false, canEnable: true, canDisable: false, revision: "mode-1" } };
      }
      return {};
    });
    vi.mocked(useMutation).mockImplementation((mutation) => {
      if (mutation === refereeReviewApi.decide) return decide as never;
      if (mutation === refereeReviewApi.setMode) return setMode as never;
      return vi.fn() as never;
    });
    vi.mocked(useQuery).mockImplementation((...args) => {
      const [query, parameters] = args;
      if (parameters === "skip") return undefined;
      if (query === api.admin.listAssignmentBoard) return [{
        _id: matchId, teamName: row.teamName, opponent: row.opponent, isHome: row.isHome,
        scheduledAt, status: "scheduled", publicCode: "REVIEW", matchQualificationTags: ["JO12"],
      }] as never;
      if (query === api.matches.listActiveReferees) return [{ id: candidateId, name: "Proefscheidsrechter", qualificationTags: ["JO12"] }] as never;
      return [] as never;
    });
  });

  it("needs confirmation and refuses to send a stale decision", () => {
    const view = render(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Indelen" }));
    expect(screen.getByText("Indelen bevestigen")).toBeVisible();
    expect(decide).not.toHaveBeenCalled();
    rows = [{ ...row, revision: "pending-2" }];
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
    expect(decide).not.toHaveBeenCalled();
  });

  it("looks up only the candidate selected for Indelen and hides the old status when the pending row changes", () => {
    rows = [row, { ...row, matchId: "another-match" as Id<"matches">, teamName: "DIA JO13-1" }];
    const view = render(<AssignmentReviewQueue />);
    expect(vi.mocked(useQueries).mock.calls.some(([requests]) => requests.availability)).toBe(false);

    fireEvent.click(screen.getAllByRole("button", { name: "Indelen" })[0]);
    expect(screen.getByText("Dagbeschikbaarheid laden…")).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
    expect(vi.mocked(useQueries)).toHaveBeenLastCalledWith({
      availability: { query: refereeAvailabilityApi.adminMatch, args: { matchId } },
    });
    availability = { date: savedDate, entries: [{ refereeId: candidateId, status: "available" }] };
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByText("Dagbeschikbaarheid · Beschikbaar")).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeEnabled();

    rows = [{ ...row, status: "searching", candidate: undefined, revision: "pending-2" }];
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.queryByText("Dagbeschikbaarheid · Beschikbaar")).not.toBeInTheDocument();
    expect(vi.mocked(useQueries)).toHaveBeenLastCalledWith({});
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
  });

  it("separates true unset from mismatched, disconnected, denials and failed availability reads", () => {
    availability = { date: "2026-12-18", entries: [{ refereeId: candidateId, status: "available" }] };
    const view = render(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Indelen" }));
    expect(screen.getByText(/hoort bij een andere speeldag/)).toBeVisible();
    expect(screen.queryByText(/niet doorgegeven/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();

    availability = new Error("Unavailable");
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByText(/kon niet worden opgehaald/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
    availability = null;
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByText(/kon niet worden gecontroleerd/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();

    availability = { date: savedDate, entries: [] };
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByText("Dagbeschikbaarheid · Niet doorgegeven")).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeEnabled();

    connected = false;
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByText(/tijdelijk niet beschikbaar zonder verbinding/)).toBeVisible();
    expect(screen.queryByText(/niet doorgegeven/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
    expect(vi.mocked(useQueries)).toHaveBeenLastCalledWith({});
  });

  it("shows explicit unavailability for the chosen candidate and keeps Verder zoeken available", async () => {
    availability = { date: savedDate, entries: [{ refereeId: candidateId, status: "unavailable" }] };
    render(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Indelen" }));
    expect(screen.getByText("Dagbeschikbaarheid · Verhinderd")).toBeVisible();
    expect(screen.getByRole("button", { name: "Bevestigen" })).toBeDisabled();
    expect(decide).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
    vi.mocked(useQueries).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Verder zoeken" }));
    expect(vi.mocked(useQueries).mock.calls.some(([requests]) => requests.availability)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Bevestigen" }));
    await screen.findByText("De wedstrijd staat open voor een andere scheidsrechter.");
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ matchId, decision: "search" }));
  });

  it("replays the exact confirmed decision when acknowledgment was lost and the row vanished", async () => {
    availability = { date: savedDate, entries: [] };
    decide.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ deduped: true });
    const view = render(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Indelen" }));
    fireEvent.click(screen.getByRole("button", { name: "Bevestigen" }));
    await screen.findByText(/bevestiging is onzeker/);
    availability = { date: savedDate, entries: [{ refereeId: candidateId, status: "unavailable" }] };
    view.rerender(<AssignmentReviewQueue />);
    expect(screen.getByRole("button", { name: "Opnieuw proberen" })).toBeEnabled();
    rows = [];
    view.rerender(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Opnieuw proberen" }));
    await screen.findByText("Scheidsrechter ingedeeld.");
    expect(decide).toHaveBeenCalledTimes(2);
    expect(decide.mock.calls[0]).toEqual(decide.mock.calls[1]);
    expect(decide.mock.calls[0][0]).toMatchObject({ matchId, decision: "assign", revision: row.revision });
  });

  it("opens the existing assignment editor after choosing Verder zoeken", async () => {
    render(<AssignmentReviewQueue />);
    fireEvent.click(screen.getByRole("button", { name: "Verder zoeken" }));
    expect(decide).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Bevestigen" }));
    const editor = within(await screen.findByRole("dialog", { name: row.teamName }));
    expect(editor.getByRole("button", { name: /Proefscheidsrechter/ })).toBeVisible();
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ matchId, decision: "search", revision: row.revision }));
  });

  it("enables review mode for just the selected match after confirmation", async () => {
    render(<AssignmentReviewMode matchId={matchId} />);
    fireEvent.click(screen.getByRole("button", { name: "Eerst beoordelen aanzetten" }));
    expect(setMode).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Bevestigen" }));
    await waitFor(() => expect(setMode).toHaveBeenCalledWith(expect.objectContaining({ matchId, enabled: true, revision: "mode-1" })));
    expect(await screen.findByText("Aanmeldingen gaan eerst naar Te beoordelen.")).toBeVisible();
  });
});
