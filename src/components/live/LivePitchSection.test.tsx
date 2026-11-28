import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LivePitchSection } from "./LivePitchSection";

describe("LivePitchSection", () => {
  it.each(["8v8_1-3-3-1", "11v11_1-4-3-3"])(
    "uses compact shields for %s while keeping the field scrollable",
    (formationId) => {
      render(
        <LivePitchSection
          formationId={formationId}
          teamName="DIA"
          lineup={[
            { id: "keeper", name: "Sam", number: 1, onField: true, isKeeper: true, fieldSlotIndex: 0 },
          ]}
        />,
      );

      const card = screen.getByTestId("field-player-keeper");
      expect(card.firstElementChild).toHaveStyle({ width: "clamp(30px, 12cqw, 52px)" });
      expect(within(card).getByText("Sam")).toBeInTheDocument();
      expect(within(card).getByText("1")).toBeInTheDocument();
      expect(card.closest(".touch-auto")).toBeInTheDocument();
    },
  );
});
