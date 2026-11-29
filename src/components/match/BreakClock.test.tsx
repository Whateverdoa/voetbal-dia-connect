import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BreakClock } from "./BreakClock";

describe("BreakClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the correct remaining time when a phone returns to the page", () => {
    const now = Date.now();
    render(<BreakClock scheduledBreakEndAt={now + 60_000} />);
    expect(screen.getByText("01:00")).toBeInTheDocument();

    vi.setSystemTime(now + 45_000);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(screen.getByText("00:15")).toBeInTheDocument();
    expect(screen.getByText("Automatisch hervatten na rust")).toBeInTheDocument();
  });

  it("waits for a manual restart when a suspended countdown expires", () => {
    const now = Date.now();
    const { rerender } = render(<BreakClock autoStart={false} />);
    expect(screen.queryByText("Rustklok")).not.toBeInTheDocument();

    rerender(<BreakClock autoStart={false} scheduledBreakEndAt={now + 30_000} />);
    expect(screen.getByText("00:30")).toBeInTheDocument();

    vi.setSystemTime(now + 35_000);
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
    });

    expect(screen.getByText("00:00")).toBeInTheDocument();
    expect(screen.getByText("Rust voorbij")).toBeInTheDocument();
  });
});
