"use client";

import { useQuery } from "convex/react";
import { useParams, useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { PresentationShell } from "@/components/presentation/PresentationShell";
import { PresentTacticsBoard } from "@/components/presentation/PresentTacticsBoard";
import {
  PresentationAccessDenied,
  StaffPresentationGate,
} from "@/components/presentation/StaffPresentationGate";
import {
  PresentStudio,
  parseStudioTab,
} from "@/components/presentation/PresentStudio";
import { SHOW_SPELERSKAARTEN } from "@/lib/presentation/surfaces";

export default function PresentTeamPage() {
  return (
    <StaffPresentationGate>
      <TeamPresentation />
    </StaffPresentationGate>
  );
}

function TeamPresentation() {
  const params = useParams();
  const search = useSearchParams();
  const slug = String(params.slug ?? "");
  const kiosk = search.get("kiosk") === "1";
  const pinnedCode = search.get("code")?.trim().toUpperCase() ?? "";
  const initialTab = parseStudioTab(search.get("tab"), "kleedkamer");

  const team = useQuery(
    api.presentationQueries.getTeamPresentation,
    { teamSlug: slug }
  );
  const matchCode = team ? pinnedCode || team.liveMatch?.publicCode || "" : "";
  const result = useQuery(
    api.presentationQueries.getMatchPresentation,
    matchCode ? { publicCode: matchCode } : "skip"
  );
  const match = result && result.teamId === team?.teamId ? result : null;
  const deck = useQuery(
    api.presentationQueries.getTeamDeckPublic,
    SHOW_SPELERSKAARTEN && match ? { teamSlug: match.teamSlug } : "skip"
  );

  if (team === undefined || (matchCode && result === undefined)) {
    return (
      <PresentationShell title="Laden…">
        <p className="text-slate-400">Presentatie laden…</p>
      </PresentationShell>
    );
  }

  if (team === null) {
    return (
      <PresentationAccessDenied body="Dit team is niet beschikbaar voor jouw account." />
    );
  }

  if (pinnedCode && !match) {
    return (
      <PresentationAccessDenied body="Deze wedstrijd is niet beschikbaar voor dit team en account." />
    );
  }

  return (
    <PresentationShell
      title={team.teamName}
      subtitle={
        match
          ? `vs ${match.opponent} · ${match.status}`
          : "Kies een wedstrijd via Coach → Presenteren"
      }
      kiosk={kiosk}
    >
      {match ? (
        <PresentStudio
          match={match}
          deck={deck}
          kiosk={kiosk}
          initialTab={initialTab}
        />
      ) : (
        <PresentTacticsBoard match={null} kiosk={kiosk} />
      )}
    </PresentationShell>
  );
}
