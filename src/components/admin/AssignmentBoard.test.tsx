import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMutation, useQueries, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { matchDutyApi } from "@/lib/matchDutyApi";
import { getAssignmentDateKey, getAssignmentDateLabel } from "@/lib/admin/assignmentBoard";
import { availabilityDateKey } from "@/lib/referee/availabilityDates";
import { refereeAvailabilityApi } from "@/lib/referee/availabilityApi";
import { AssignmentBoard } from "./AssignmentBoard";

const mockUseQuery = vi.mocked(useQuery);
const mockUseMutation = vi.mocked(useMutation);
const mockUseQueries = vi.mocked(useQueries);

const matchDayOne = new Date(2026, 2, 14, 10, 0).getTime();
const matchDayTwo = new Date(2026, 2, 21, 11, 30, 37, 921).getTime();
const sameWeekSunday = new Date(2026, 2, 15, 14, 0).getTime();

const boardMatches = [
  {
    _id: "match-1",
    clubId: "club-dia",
    clubName: "vv DIA",
    teamId: "team-1",
    teamName: "JO11-1",
    opponent: "SCO",
    isHome: true,
    status: "scheduled",
    publicCode: "AAA111",
    scheduledAt: matchDayOne,
    currentQuarter: 1,
    quarterCount: 4,
    homeScore: 0,
    awayScore: 0,
    coachName: "Coach A",
    refereeName: null,
    dateKey: getAssignmentDateKey(matchDayOne),
    dateLabel: getAssignmentDateLabel(matchDayOne),
    matchQualificationTags: ["JO11", "8v8"],
    refereeQualificationTags: [],
    qualificationState: "onbekend",
  },
  {
    _id: "match-2",
    clubId: "club-dia",
    clubName: "vv DIA",
    teamId: "team-1",
    teamName: "JO11-1",
    opponent: "Gilze",
    isHome: false,
    status: "finished",
    publicCode: "BBB222",
    scheduledAt: matchDayOne,
    currentQuarter: 2,
    quarterCount: 4,
    homeScore: 1,
    awayScore: 2,
    coachName: "Coach A",
    refereeName: "Ref A",
    refereeId: "ref-1",
    dateKey: getAssignmentDateKey(matchDayOne),
    dateLabel: getAssignmentDateLabel(matchDayOne),
    matchQualificationTags: ["JO11", "8v8"],
    refereeQualificationTags: ["JO11", "8v8"],
    qualificationState: "geschikt",
  },
  {
    _id: "match-3",
    clubId: "club-dia",
    clubName: "vv DIA",
    teamId: "team-2",
    teamName: "JO12-1",
    opponent: "Baronie",
    isHome: true,
    status: "scheduled",
    publicCode: "CCC333",
    scheduledAt: matchDayTwo,
    currentQuarter: 1,
    quarterCount: 4,
    homeScore: 0,
    awayScore: 0,
    coachName: "Coach B",
    refereeName: null,
    dateKey: getAssignmentDateKey(matchDayTwo),
    dateLabel: getAssignmentDateLabel(matchDayTwo),
    matchQualificationTags: ["JO12", "8v8"],
    refereeQualificationTags: [],
    qualificationState: "onbekend",
  },
  {
    _id: "match-4",
    clubId: "club-other",
    clubName: "Testclub",
    teamId: "team-3",
    teamName: "JO13-1",
    opponent: "TSC",
    isHome: true,
    status: "scheduled",
    publicCode: "DDD444",
    scheduledAt: matchDayOne,
    currentQuarter: 1,
    quarterCount: 4,
    homeScore: 0,
    awayScore: 0,
    coachName: "Coach C",
    refereeName: null,
    dateKey: getAssignmentDateKey(matchDayOne),
    dateLabel: getAssignmentDateLabel(matchDayOne),
    matchQualificationTags: ["JO13", "11v11"],
    refereeQualificationTags: [],
    qualificationState: "onbekend",
  },
  {
    _id: "match-5",
    clubId: "club-dia",
    clubName: "vv DIA",
    teamId: "team-4",
    teamName: "VR1",
    opponent: "Bavel",
    isHome: true,
    status: "scheduled",
    publicCode: "EEE555",
    scheduledAt: sameWeekSunday,
    currentQuarter: 1,
    quarterCount: 2,
    homeScore: 0,
    awayScore: 0,
    coachName: "Coach D",
    refereeName: null,
    dateKey: getAssignmentDateKey(sameWeekSunday),
    dateLabel: getAssignmentDateLabel(sameWeekSunday),
    matchQualificationTags: ["11v11"],
    refereeQualificationTags: [],
    qualificationState: "onbekend",
  },
] as const;

const referees = [
  { id: "ref-1", name: "Ref A", qualificationTags: ["JO11", "8v8"] },
  { id: "ref-2", name: "Ref B", qualificationTags: ["JO12", "8v8"] },
] as const;

describe("AssignmentBoard", () => {
  const mockUpdateMatch = vi.fn();
  const mockAddPlayerToMatch = vi.fn();
  const mockCreatePlayerAndAddToMatch = vi.fn();
  const mockDeleteMatch = vi.fn();
  const mockCreateMatch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQueries.mockImplementation(({ availability }) => {
      if (availability?.query !== refereeAvailabilityApi.adminMatch) return {};
      const match = boardMatches.find(({ _id }) => _id === availability.args.matchId);
      return match && "scheduledAt" in match
        ? { availability: { date: availabilityDateKey(match.scheduledAt!), entries: [] } }
        : {};
    });
    vi.spyOn(Date, "now").mockReturnValue(matchDayOne);

    mockUseQuery.mockImplementation((...args) => {
      const [query] = args;
      if (query === api.admin.listAssignmentBoard) return boardMatches as never;
      if (query === api.admin.listAllTeams) return [] as never;
      if (query === api.admin.listCoaches) return [] as never;
      if (query === api.matches.listActiveReferees) return referees as never;
      if (query === api.admin.listTeamPlayersNotInMatch) return [] as never;
      if (query === api.admin.listPlayersByTeam) return [] as never;
      return undefined;
    });

    mockUseMutation.mockImplementation((mutation) => {
      if (mutation === api.admin.updateMatch) return mockUpdateMatch as never;
      if (mutation === api.admin.addPlayerToMatch) return mockAddPlayerToMatch as never;
      if (mutation === api.admin.createPlayerAndAddToMatch) return mockCreatePlayerAndAddToMatch as never;
      if (mutation === api.admin.deleteMatch) return mockDeleteMatch as never;
      if (mutation === api.admin.createMatch) return mockCreateMatch as never;
      return vi.fn() as never;
    });

    mockUpdateMatch.mockResolvedValue(undefined);
    mockAddPlayerToMatch.mockResolvedValue(undefined);
    mockCreatePlayerAndAddToMatch.mockResolvedValue(undefined);
    mockDeleteMatch.mockResolvedValue(undefined);
    mockCreateMatch.mockResolvedValue({ publicCode: "NEW111" });
  });

  afterEach(() => vi.restoreAllMocks());

  it("shows this week's home and away matches across all playdays with a direct assignment action", () => {
    render(<AssignmentBoard />);

    expect(screen.getByRole("button", { name: "Toewijzen JO11-1 vs SCO" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Open JO11-1 @ Gilze" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Toewijzen VR1 vs Bavel" })).toBeVisible();
    expect(screen.queryByText("JO12-1 vs Baronie")).not.toBeInTheDocument();
    expect(screen.queryByText("JO13-1 vs TSC")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zonder scheidsrechter (2)" }));
    expect(screen.queryByText("JO11-1 @ Gilze")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Alle" }));
    fireEvent.click(screen.getByText("Filters", { exact: true }));
    fireEvent.change(screen.getByLabelText("Locatie"), { target: { value: "thuis" } });
    expect(screen.queryByText("JO11-1 @ Gilze")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Speeldag"), { target: { value: getAssignmentDateKey(sameWeekSunday) } });
    expect(screen.queryByText("JO11-1 vs SCO")).not.toBeInTheDocument();
    expect(screen.getByText("VR1 vs Bavel")).toBeVisible();
  });

  it("switches clubs and weeks, searches, then opens the assignment panel", async () => {
    const readQuery = mockUseQuery.getMockImplementation()!;
    mockUseQuery.mockImplementation((...args) => args[0] === matchDutyApi.get
      ? { canAssignReporter: true } as never
      : readQuery(...args));
    render(<AssignmentBoard />);

    fireEvent.change(screen.getByLabelText("Club"), { target: { value: "club-other" } });
    expect(screen.getByText("JO13-1 vs TSC")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Club"), { target: { value: "club-dia" } });
    fireEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    expect(screen.queryByText("JO11-1 vs SCO")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Zoek wedstrijd" }), {
      target: { value: "Baronie" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Toewijzen JO12-1 vs Baronie" }));

    expect(await screen.findByText("Wedstrijdpaneel")).toBeInTheDocument();
    expect(screen.getByText("Toewijzing")).toBeInTheDocument();
    const reporterSummary = screen.getByText("Reporter beheren");
    expect(reporterSummary).toBeVisible();
    expect(reporterSummary.closest("form")).toBeNull();
    expect(mockUseQuery).toHaveBeenCalledWith(matchDutyApi.get, { matchId: "match-3" });
  });

  it("offers a direct assignment shortcut on narrow screens when earlier matches are already assigned", () => {
    const readQuery = mockUseQuery.getMockImplementation()!;
    const matches = boardMatches.map((match) =>
      match._id === "match-1" ? { ...match, refereeId: "ref-1", refereeName: "Ref A" } : match,
    );
    mockUseQuery.mockImplementation((...args) =>
      args[0] === api.admin.listAssignmentBoard ? matches as never : readQuery(...args),
    );
    render(<AssignmentBoard />);

    const shortcut = screen.getByRole("region", { name: "Openstaande wedstrijd" });
    const action = within(shortcut).getByRole("button", { name: "Toewijzen VR1 vs Bavel" });
    const playday = screen.getByRole("region", { name: getAssignmentDateLabel(sameWeekSunday) });
    const regularAction = within(playday).getByRole("button", { name: "Toewijzen VR1 vs Bavel" });
    expect(action.getAttribute("aria-describedby")).not.toBe(regularAction.getAttribute("aria-describedby"));

    fireEvent.click(action);
    expect(screen.getByRole("dialog", { name: "VR1" })).toBeVisible();
  });

  it("keeps clicks inside the match dialog and restores focus after dismissing it", () => {
    render(<AssignmentBoard />);

    const trigger = within(screen.getByRole("region", { name: getAssignmentDateLabel(matchDayOne) }))
      .getByRole("button", { name: "Toewijzen JO11-1 vs SCO" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "JO11-1" });
    const heading = within(dialog).getByRole("heading", { name: "JO11-1" });
    expect(heading).toHaveFocus();
    fireEvent.click(heading);
    expect(dialog).toBeVisible();

    fireEvent.click(dialog);
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent(screen.getByRole("dialog", { name: "JO11-1" }), new Event("cancel", { cancelable: true }));
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("saves a new referee assignment and can reset pending field changes", async () => {
    render(<AssignmentBoard />);

    fireEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    fireEvent.click(screen.getByRole("button", { name: "Toewijzen JO12-1 vs Baronie" }));

    const opponentInput = await screen.findByDisplayValue("Baronie");
    fireEvent.change(opponentInput, { target: { value: "Baronie JO12-2" } });
    fireEvent.click(screen.getByText("Ref B"));
    fireEvent.click(screen.getByText("Opslaan"));

    await waitFor(() => {
      expect(mockUpdateMatch).toHaveBeenCalledWith(
        {
          matchId: "match-3",
          opponent: "Baronie JO12-2",
          refereeId: "ref-2",
          expectedRefereeScheduledAt: matchDayTwo,
        }
      );
    });

    expect(within(screen.getByRole("dialog")).getByRole("status")).toHaveTextContent("Wedstrijd bijgewerkt");

    fireEvent.change(screen.getByDisplayValue("Baronie JO12-2"), {
      target: { value: "Test wijziging" },
    });
    fireEvent.click(screen.getByText("Annuleren"));

    expect(screen.getByDisplayValue("Baronie")).toBeInTheDocument();
  });

  it("shows day counts and candidate declarations only for the confirmed match day", () => {
    const date = availabilityDateKey(matchDayOne);
    mockUseQueries.mockImplementation(({ availability }) => {
      if (availability?.query === refereeAvailabilityApi.adminDays) {
        return { availability: [{ date, available: 1, unavailable: 0 }] };
      }
      if (availability?.query === refereeAvailabilityApi.adminMatch) {
        return { availability: { date, entries: [{ refereeId: "ref-1", status: "available" }] } };
      }
      return {};
    });
    render(<AssignmentBoard />);

    expect(screen.getByText("Beschikbaarheid · 1 beschikbaar · 0 niet beschikbaar · 1 niet doorgegeven")).toBeVisible();
    expect(mockUseQueries).toHaveBeenCalledWith({ availability: {
      query: refereeAvailabilityApi.adminDays,
      args: { dates: ["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-12", "2026-03-13", "2026-03-14", "2026-03-15"] },
    } });
    const firstWeekRequest = mockUseQueries.mock.calls.at(-1)?.[0];
    fireEvent.change(screen.getByRole("searchbox", { name: "Zoek wedstrijd" }), { target: { value: "SCO" } });
    expect(mockUseQueries.mock.calls.at(-1)?.[0]).toBe(firstWeekRequest);

    fireEvent.click(screen.getByRole("button", { name: "Toewijzen JO11-1 vs SCO" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(mockUseQueries).toHaveBeenCalledWith({ availability: {
      query: refereeAvailabilityApi.adminMatch, args: { matchId: "match-1" },
    } });
    expect(dialog.getByRole("button", { name: /Ref A.*geschikt.*Beschikbaar/ })).toBeVisible();
    expect(dialog.getByRole("button", { name: /Ref B.*geschikt.*Niet doorgegeven/ })).toBeVisible();
    const lastMatchAvailability = () => mockUseQueries.mock.calls.findLast(([requests]) =>
      requests.availability?.query === refereeAvailabilityApi.adminMatch)?.[0];
    const firstMatchRequest = lastMatchAvailability();
    fireEvent.change(dialog.getByLabelText("Tegenstander"), { target: { value: "SCO proef" } });
    expect(lastMatchAvailability()).toBe(firstMatchRequest);

    fireEvent.change(dialog.getByLabelText("Datum/tijd"), { target: { value: "2026-03-16T10:00" } });
    expect(dialog.queryByText("Niet doorgegeven")).not.toBeInTheDocument();
    expect(dialog.getByText(/Kies een nieuwe scheidsrechter om de beschikbaarheid/)).toBeVisible();
    expect(mockUpdateMatch).not.toHaveBeenCalled();
  });

  it("only sends a new assignment after checking the exact chosen referee and changed day", async () => {
    const date = availabilityDateKey(matchDayOne);
    const nextDate = "2026-03-16";
    let response: { date: string; refereeId: string; status: string } | undefined;
    mockUseQueries.mockImplementation(({ availability, candidate }) => {
      if (availability?.query === refereeAvailabilityApi.adminMatch) {
        return { availability: { date, entries: [{ refereeId: "ref-2", status: "unavailable" }] } };
      }
      if (candidate?.query === refereeAvailabilityApi.adminCandidateDay) return { candidate: response };
      return {};
    });
    const view = render(<AssignmentBoard />);
    fireEvent.click(screen.getByRole("button", { name: "Toewijzen JO11-1 vs SCO" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: /Ref B.*Niet beschikbaar/ })).toBeDisabled();

    fireEvent.change(dialog.getByLabelText("Datum/tijd"), { target: { value: `${nextDate}T10:00` } });
    fireEvent.click(dialog.getByRole("button", { name: /Ref B/ }));
    expect(mockUseQueries).toHaveBeenCalledWith({
      candidate: { query: refereeAvailabilityApi.adminCandidateDay, args: { date: nextDate, refereeId: "ref-2" } },
    });
    const save = dialog.getByRole("button", { name: "Opslaan" });
    expect(save).toBeDisabled();
    response = { date: nextDate, refereeId: "ref-1", status: "available" };
    view.rerender(<AssignmentBoard />);
    expect(save).toBeDisabled();
    response = { date: nextDate, refereeId: "ref-2", status: "unavailable" };
    view.rerender(<AssignmentBoard />);
    expect(dialog.getByText(/Deze scheidsrechter is verhinderd/)).toBeVisible();
    expect(save).toBeDisabled();
    expect(mockUpdateMatch).not.toHaveBeenCalled();
    response = { date: nextDate, refereeId: "ref-2", status: "available" };
    view.rerender(<AssignmentBoard />);
    fireEvent.click(save);
    await waitFor(() => expect(mockUpdateMatch).toHaveBeenCalledWith({
      matchId: "match-1", refereeId: "ref-2", expectedRefereeScheduledAt: matchDayOne,
      scheduledAt: Date.parse(`${nextDate}T10:00`),
    }));
  });
});
