"use client";

import { useQuery } from "convex/react";
import { useParams, useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { PresentationShell } from "@/components/presentation/PresentationShell";
import {
  PresentationAccessDenied,
  StaffPresentationGate,
} from "@/components/presentation/StaffPresentationGate";
import {
  PresentStudio,
  parseStudioTab,
} from "@/components/presentation/PresentStudio";
import { SHOW_SPELERSKAARTEN } from "@/lib/presentation/surfaces";

export default function PresentMatchTacticsPage() {
  return (
    <StaffPresentationGate>
      <MatchTactics />
    </StaffPresentationGate>
  );
}

function MatchTactics() {
  const params = useParams();
  const search = useSearchParams();
  const code = String(params.code ?? "").trim().toUpperCase();
  const kiosk = search.get("kiosk") === "1";
  const initialTab = parseStudioTab(search.get("tab"), "tactiek");

  const match = useQuery(
    api.presentationQueries.getMatchPresentation,
    { publicCode: code }
  );
  const deck = useQuery(
    api.presentationQueries.getTeamDeckPublic,
    SHOW_SPELERSKAARTEN && match ? { teamSlug: match.teamSlug } : "skip"
  );

  if (match === undefined) {
    return (
      <PresentationShell title="Laden…">
        <p className="text-slate-400">Presentatie laden…</p>
      </PresentationShell>
    );
  }

  if (match === null) {
    return (
      <PresentationAccessDenied body="Deze wedstrijd is niet beschikbaar voor jouw account." />
    );
  }

  return (
    <PresentationShell
      title={`${match.teamName} vs ${match.opponent}`}
      subtitle={`Presentatie · ${match.publicCode}`}
      kiosk={kiosk}
    >
      <PresentStudio
        match={match}
        deck={deck}
        kiosk={kiosk}
        initialTab={initialTab}
      />
    </PresentationShell>
  );
}
