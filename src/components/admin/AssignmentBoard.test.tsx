import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { getAssignmentDateKey, getAssignmentDateLabel } from "@/lib/admin/assignmentBoard";
import { AssignmentBoard } from "./AssignmentBoard";

const mockUseQuery = vi.mocked(useQuery);
const mockUseMutation = vi.mocked(useMutation);

const matchDayOne = new Date(2026, 2, 14, 10, 0).getTime();
const matchDayTwo = new Date(2026, 2, 21, 11, 30).getTime();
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
    sportlinkWedstrijdnummer: "8654321",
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

  it("shows a finished match handoff and cards in the authenticated admin panel", () => {
    const readQuery = mockUseQuery.getMockImplementation()!;
    mockUseQuery.mockImplementation((...args) =>
      args[0] === api.matches.getForReferee
        ? { events: [{ _id: "card-1", type: "yellow_card", displayMinute: 19, playerName: "Testspeler" }] } as never
        : readQuery(...args),
    );
    render(<AssignmentBoard />);
    fireEvent.click(screen.getByRole("button", { name: "Open JO11-1 @ Gilze" }));

    expect(mockUseQuery).toHaveBeenCalledWith(api.matches.getForReferee, { matchId: "match-2" });
    const form = within(screen.getByRole("region", { name: "KNVB-wedstrijdformulier" }));
    expect(form.getByText("8654321")).toBeVisible();
    expect(form.getByText(/19′ · JO11-1 · Testspeler/)).toBeVisible();
    expect(form.getByRole("link", { name: /Open Sportlink Club/ })).toBeVisible();
    expect(form.getByRole("link", { name: "Naar KNVB Wedstrijdzaken" })).toHaveAttribute("href", expect.stringContaining("9000268574"));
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
        expect.objectContaining({
          matchId: "match-3",
          opponent: "Baronie JO12-2",
          refereeId: "ref-2",
        })
      );
    });

    expect(within(screen.getByRole("dialog")).getByRole("status")).toHaveTextContent("Wedstrijd bijgewerkt");

    fireEvent.change(screen.getByDisplayValue("Baronie JO12-2"), {
      target: { value: "Test wijziging" },
    });
    fireEvent.click(screen.getByText("Annuleren"));

    expect(screen.getByDisplayValue("Baronie")).toBeInTheDocument();
  });
});
