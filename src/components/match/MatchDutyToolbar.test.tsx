import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useMutation, useQuery } from "convex/react";
import { beforeEach, expect, it, vi } from "vitest";
import { matchDutyApi } from "@/lib/matchDutyApi";
import type { Id } from "@/convex/_generated/dataModel";
import { MatchDutyToolbar } from "./MatchDutyToolbar";

const matchId = "match-1" as Id<"matches">;
const assignedToReporter = {
  managed: true,
  version: 3,
  holder: "reporter",
  isHolder: false,
  canClaimCoach: true,
  canClaimReferee: true,
  canRelease: false,
  status: "live",
};
const claim = vi.fn<() => Promise<number>>();
const release = vi.fn<() => Promise<number>>();

beforeEach(() => {
  claim.mockReset().mockResolvedValue(4);
  release.mockReset().mockResolvedValue(5);
  vi.mocked(useMutation).mockImplementation((reference) => (
    reference === matchDutyApi.claim ? claim : release
  ) as unknown as ReturnType<typeof useMutation>);
  vi.mocked(useQuery).mockReturnValue(assignedToReporter);
});

it.each(["coach", "referee"] as const)("takes over with the server revision and exact %s role", async (role) => {
  const { rerender } = render(<MatchDutyToolbar matchId={matchId} role={role} />);
  expect(screen.getByRole("status")).toHaveTextContent("Reporter bedient de wedstrijd.");
  fireEvent.click(screen.getByRole("button", { name: "Bediening overnemen" }));

  await waitFor(() => expect(claim).toHaveBeenCalledExactlyOnceWith({ matchId, expectedVersion: 3, role }));
  expect(screen.getByRole("button", { name: "Even wachten…" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("Reporter bedient de wedstrijd.");

  vi.mocked(useQuery).mockReturnValue({ ...assignedToReporter, version: 4, holder: role, isHolder: true, canRelease: true });
  rerender(<MatchDutyToolbar matchId={matchId} role={role} />);
  expect(screen.getByRole("status")).toHaveTextContent("Jij bedient de wedstrijd.");
  fireEvent.click(screen.getByRole("button", { name: "Bediening vrijgeven" }));
  await waitFor(() => expect(release).toHaveBeenCalledExactlyOnceWith({ matchId, expectedVersion: 4 }));
});

it("keeps the existing role label and hides actions when the role may not take over", () => {
  vi.mocked(useQuery).mockReturnValue({ ...assignedToReporter, holder: "referee", canClaimCoach: false });
  render(<MatchDutyToolbar matchId={matchId} role="coach" />);
  expect(screen.getByRole("status")).toHaveTextContent("Scheidsrechter bedient de wedstrijd.");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
