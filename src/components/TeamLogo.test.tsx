import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TeamLogo } from "./TeamLogo";

describe("TeamLogo", () => {
  it("shows the verified club logo when a match has no image", () => {
    render(<TeamLogo logoUrl={null} teamName="Kloetinge JO14-1" />);

    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/kloetinge.png");
  });

  it("prefers the local crest to a signed Sportlink URL and distinguishes club names", () => {
    render(
      <TeamLogo
        logoUrl="https://binaries.sportlink.com/KNVB-production-DOCUMENT/example?expires=1"
        teamName="Unitas’30 O9-2"
      />,
    );

    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/unitas30.png");
  });

  it("ignores provider placeholders", () => {
    render(
      <TeamLogo
        logoUrl="https://cache.voetbalassist.nl/Images/GeenClubLogo.png"
        teamName="Kloetinge JO14-1"
      />,
    );

    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/kloetinge.png");
  });

  it("uses the combined crest for the Zwaluwe and DHV youth team", () => {
    render(<TeamLogo logoUrl={null} teamName="SJO Zwaluwe/DHV O10-2" />);

    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/sjo-zwaluwe-dhv.jpg");
  });

  it("tries a supplied logo, then the known club crest, then initials", () => {
    const { rerender } = render(<TeamLogo logoUrl="/custom.png" teamName="Kloetinge JO14-1" />);

    expect(screen.getByRole("img")).toHaveAttribute("src", "/custom.png");
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/kloetinge.png");
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByLabelText("Logo Kloetinge JO14-1")).toHaveTextContent("KL");

    rerender(<TeamLogo logoUrl={null} teamName="Unitas O14-1" />);
    expect(screen.getByRole("img")).toHaveAttribute("src", "/logos/unitas.png");
  });

  it("does not match a club when only the first letters are shared", () => {
    render(<TeamLogo logoUrl={null} teamName="Scotland O14-1" />);

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByLabelText("Logo Scotland O14-1")).toHaveTextContent("SC");
  });
});
