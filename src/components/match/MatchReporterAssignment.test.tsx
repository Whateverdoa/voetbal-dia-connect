import { act, fireEvent, render, screen } from "@testing-library/react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { beforeEach, expect, it, vi } from "vitest";
import { matchDutyApi } from "@/lib/matchDutyApi";
import type { Id } from "@/convex/_generated/dataModel";
import { MatchReporterAssignment } from "./MatchReporterAssignment";

const matchId = "match-1" as Id<"matches">;
const reporterEmail = "reporter@example.test";
const initialConnection: ReturnType<typeof useConvexConnectionState> = {
  hasInflightRequests: false,
  isWebSocketConnected: true,
  timeOfOldestInflightRequest: null,
  hasEverConnected: true,
  connectionCount: 1,
  connectionRetries: 0,
  inflightMutations: 0,
  inflightActions: 0,
};
const assignReporter = vi.fn<() => Promise<null>>();

function renderOpen() {
  const view = render(<MatchReporterAssignment matchId={matchId} />);
  fireEvent.click(screen.getByText("Reporter beheren"));
  return view;
}

beforeEach(() => {
  assignReporter.mockReset().mockResolvedValue(null);
  vi.mocked(useMutation).mockReturnValue(assignReporter as unknown as ReturnType<typeof useMutation>);
  vi.mocked(useQuery).mockReturnValue({ canAssignReporter: true });
  vi.mocked(useConvexConnectionState).mockReturnValue(initialConnection);
});

it("keeps Reporter assignment hidden without the match capability", () => {
  vi.mocked(useQuery).mockReturnValue({ canAssignReporter: false });
  render(<MatchReporterAssignment matchId={matchId} />);
  expect(useQuery).toHaveBeenCalledWith(matchDutyApi.get, { matchId });
  expect(screen.queryByText("Reporter beheren")).not.toBeInTheDocument();
  expect(assignReporter).not.toHaveBeenCalled();
});

it("normalizes the address and only locks the form while the write is pending", async () => {
  const pending = Promise.withResolvers<null>();
  assignReporter.mockReturnValueOnce(pending.promise);
  const { rerender } = renderOpen();
  fireEvent.change(screen.getByLabelText("E-mailadres van de Reporter"), { target: { value: "Reporter@EXAMPLE.TEST" } });

  const add = screen.getByRole("button", { name: "Reporter aanwijzen" });
  fireEvent.click(add);
  fireEvent.click(add);
  expect(assignReporter).toHaveBeenCalledExactlyOnceWith({ matchId, email: reporterEmail });
  expect(add).toBeDisabled();

  await act(async () => pending.resolve(null));
  expect(add).toBeEnabled();
  vi.mocked(useQuery).mockReturnValue({ canAssignReporter: true, reporterEmail });
  rerender(<MatchReporterAssignment matchId={matchId} />);
  expect(screen.getByText(`Toegang voor ${reporterEmail}.`)).toBeVisible();
  expect(screen.getByRole("button", { name: "E-mailadres wijzigen" })).toBeDisabled();
});

it("requires a separate revocation confirmation and blocks the write when offline", async () => {
  vi.mocked(useQuery).mockReturnValue({ canAssignReporter: true, reporterEmail });
  const { rerender } = renderOpen();
  fireEvent.click(screen.getByRole("button", { name: "Reporter intrekken" }));
  expect(assignReporter).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Annuleren" }));
  expect(screen.queryByText("Intrekken bevestigen")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Reporter intrekken" }));
  vi.mocked(useConvexConnectionState).mockReturnValue({ ...initialConnection, isWebSocketConnected: false });
  rerender(<MatchReporterAssignment matchId={matchId} />);
  const confirm = screen.getByRole("button", { name: "Intrekken bevestigen" });
  expect(confirm).toBeDisabled();
  fireEvent.click(confirm);
  expect(assignReporter).not.toHaveBeenCalled();

  vi.mocked(useConvexConnectionState).mockReturnValue(initialConnection);
  rerender(<MatchReporterAssignment matchId={matchId} />);
  await act(async () => { fireEvent.click(confirm); });
  expect(assignReporter).toHaveBeenCalledExactlyOnceWith({ matchId, email: null });
});

it("copies just the public match link after the assigned Reporter arrives from Convex", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  const duty = { canAssignReporter: true, publicCode: "abc123", status: "scheduled" };
  vi.mocked(useQuery).mockReturnValue(duty);
  const { rerender } = renderOpen();
  const button = () => screen.queryByRole("button", { name: "Kopieer Reporter-link" });
  expect(button()).not.toBeInTheDocument();

  vi.mocked(useQuery).mockReturnValue({ ...duty, reporterEmail });
  rerender(<MatchReporterAssignment matchId={matchId} />);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Kopieer Reporter-link" })); });
  expect(writeText).toHaveBeenCalledExactlyOnceWith("https://dialive.online/live/ABC123?tab=meer");
  expect(screen.getByText("Reporter-link gekopieerd.")).toBeVisible();
  expect(assignReporter).not.toHaveBeenCalled();

  vi.mocked(useQuery).mockReturnValue({ ...duty, reporterEmail, status: "finished" });
  rerender(<MatchReporterAssignment matchId={matchId} />);
  expect(button()).not.toBeInTheDocument();
});

it("offers a selectable public link if the clipboard is unavailable", async () => {
  const writeText = vi.fn().mockRejectedValue(new Error("Clipboard denied"));
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  vi.mocked(useQuery).mockReturnValue({ canAssignReporter: true, reporterEmail, publicCode: "ABC123", status: "live" });
  const { rerender } = renderOpen();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Kopieer Reporter-link" })); });
  expect(screen.getByRole("textbox", { name: "Selecteer en kopieer de Reporter-link" }))
    .toHaveValue("https://dialive.online/live/ABC123?tab=meer");

  vi.mocked(useConvexConnectionState).mockReturnValue({ ...initialConnection, isWebSocketConnected: false });
  rerender(<MatchReporterAssignment matchId={matchId} />);
  expect(screen.getByRole("button", { name: "Kopieer Reporter-link" })).toBeDisabled();
  expect(screen.queryByRole("textbox", { name: "Selecteer en kopieer de Reporter-link" })).not.toBeInTheDocument();
});
