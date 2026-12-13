import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useConvexConnectionState, useMutation, useQueries } from "convex/react";
import { getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RefereeAvailabilityChoice, RefereeAvailabilityStatus } from "@/lib/referee/availabilityApi";
import { RefereeAvailabilityPanel } from "./RefereeAvailabilityPanel";

vi.mock("convex/react", () => ({
  useConvexConnectionState: vi.fn(),
  useMutation: vi.fn(),
  useQueries: vi.fn(),
}));

const setOwn = vi.fn<(request: { date: string; status: RefereeAvailabilityChoice }) => Promise<{ status: RefereeAvailabilityChoice }>>();
const result = vi.mocked(useQueries);
const amsterdamMonday = ["2026-03-30", "2026-03-31", "2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-04-05"];

function open() {
  fireEvent.click(screen.getByText("Mijn beschikbaarheid"));
}

function select(date: string): HTMLSelectElement {
  const row = [...screen.getByRole("list", { name: "Beschikbaarheid per dag" }).querySelectorAll("li")]
    .find((element) => element.querySelector("time")?.dateTime === date);
  const input = row?.querySelector("select");
  if (!input) throw new Error(`Missing fixture date ${date}`);
  return input;
}

function connection(isWebSocketConnected: boolean) {
  vi.mocked(useConvexConnectionState).mockReturnValue({
    isWebSocketConnected, hasInflightRequests: false, timeOfOldestInflightRequest: null, hasEverConnected: true,
    connectionCount: 1, connectionRetries: 0, inflightMutations: 0, inflightActions: 0,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-29T22:30:00Z"));
  vi.clearAllMocks();
  connection(true);
  vi.mocked(useMutation).mockImplementation((mutation) => {
    expect(getFunctionName(mutation)).toBe("refereeAvailability:setOwn");
    return setOwn as unknown as ReturnType<typeof useMutation>;
  });
  result.mockReturnValue({ own: [] });
  setOwn.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("referee availability by Amsterdam day", () => {
  it("requests seven civil dates only after opening and navigates over the clock change", async () => {
    render(<RefereeAvailabilityPanel />);
    expect(result).not.toHaveBeenCalled();
    open();
    await screen.findByRole("list", { name: "Beschikbaarheid per dag" });
    const request = result.mock.lastCall?.[0].own;
    expect(request && getFunctionName(request.query)).toBe("refereeAvailability:getOwn");
    expect(request?.args.dates).toEqual(amsterdamMonday);
    expect(select("2026-03-30")).toHaveValue("unset");

    fireEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    expect(result.mock.lastCall?.[0].own.args.dates).toEqual([
      "2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Deze week" }));
    expect(result.mock.lastCall?.[0].own.args.dates).toEqual(amsterdamMonday);
    fireEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    expect(result.mock.lastCall?.[0].own.args.dates).toEqual([
      "2026-04-06", "2026-04-07", "2026-04-08", "2026-04-09", "2026-04-10", "2026-04-11", "2026-04-12",
    ]);
    expect(setOwn).not.toHaveBeenCalled();
  });

  it("writes only the selected date, locks navigation while pending and can clear availability", async () => {
    const saved = new Map<string, RefereeAvailabilityStatus>([["2026-04-04", "unavailable"]]);
    result.mockImplementation(({ own }) => ({
      own: (own.args.dates as string[]).flatMap((date) => {
        const status = saved.get(date);
        return status ? [{ date, status }] : [];
      }),
    }));
    let finish!: () => void;
    setOwn.mockImplementation(({ date, status }) => new Promise((resolve) => {
      finish = () => {
        if (status === "unset") saved.delete(date);
        else saved.set(date, status);
        resolve({ status });
      };
    }));
    render(<RefereeAvailabilityPanel />);
    open();
    await screen.findByRole("list");
    const day = select("2026-04-04");
    expect(day).toHaveValue("unavailable");
    fireEvent.change(day, { target: { value: "available" } });
    expect(setOwn).toHaveBeenLastCalledWith({ date: "2026-04-04", status: "available" });
    expect(day).toHaveValue("available");
    expect(select("2026-04-05")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Volgende week" })).toBeDisabled();
    finish();
    await screen.findByText(/opgeslagen/);
    expect(day).toHaveValue("available");

    fireEvent.change(day, { target: { value: "unset" } });
    expect(setOwn).toHaveBeenLastCalledWith({ date: "2026-04-04", status: "unset" });
    finish();
    await waitFor(() => expect(day).toBeEnabled());
    expect(day).toHaveValue("unset");
    expect(setOwn).toHaveBeenCalledTimes(2);
  });

  it("reports a rejected save and keeps the stored value", async () => {
    result.mockReturnValue({ own: [{ date: "2026-04-04", status: "unavailable" }] });
    setOwn.mockRejectedValue(new ConvexError("Scheidsrechtertoegang ontbreekt."));
    render(<RefereeAvailabilityPanel />);
    open();
    await screen.findByRole("list");
    const day = select("2026-04-04");
    fireEvent.change(day, { target: { value: "available" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Scheidsrechtertoegang ontbreekt.");
    expect(day).toHaveValue("unavailable");
    expect(day).toBeEnabled();
  });

  it("keeps denied data hidden and offers no writes without a connection", async () => {
    result.mockReturnValue({ own: null });
    const { rerender } = render(<RefereeAvailabilityPanel />);
    open();
    await screen.findByText("Je account kan hier geen beschikbaarheid doorgeven.");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();

    result.mockReturnValue({ own: new Error("Synthetic query error") });
    rerender(<RefereeAvailabilityPanel />);
    expect(screen.getByRole("alert")).toHaveTextContent("Beschikbaarheid kon niet worden opgehaald.");

    connection(false);
    result.mockReturnValue({ own: [] });
    rerender(<RefereeAvailabilityPanel />);
    expect(select("2026-04-04")).toBeDisabled();
    expect(setOwn).not.toHaveBeenCalled();
  });
});
