import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KnvbMatchFormHandoff } from "@/components/match/KnvbMatchFormHandoff";
import { isWedstrijdzakenPilot, wedstrijdzakenPilotPath } from "@/lib/wedstrijdzakenPilot";

export const metadata: Metadata = {
  title: "Wedstrijdzaken testen | DIA Live",
  robots: { index: false, follow: false },
};

// Published Sportlink result for the DIA home fixture, without player or official data.
const match = {
  sportlinkWedstrijdcode: "20722983",
  sportlinkWedstrijdnummer: "10822",
  teamName: "DIA O23-2",
  opponent: "SV Capelle O23-1",
  isHome: true,
  scheduledAt: Date.parse("2026-12-05T14:45:00+01:00"),
  status: "finished",
  homeScore: 3,
  awayScore: 3,
};

const views = [
  { value: "referee", label: "Scheidsrechter", href: wedstrijdzakenPilotPath },
  { value: "admin", label: "Beheer", href: `${wedstrijdzakenPilotPath}?weergave=beheer` },
] as const;

export default async function WedstrijdzakenPilotPage({
  searchParams,
}: {
  searchParams: Promise<{ weergave?: string | string[] }>;
}) {
  if (!isWedstrijdzakenPilot) notFound();

  const { weergave } = await searchParams;
  const audience = weergave === "beheer" ? "admin" : "referee";

  return (
    <main className="mx-auto min-h-screen max-w-xl space-y-4 px-4 py-6">
      <header className="space-y-2">
        <h1 className="text-xl font-semibold text-slate-950">Wedstrijdzaken testen</h1>
        <p className="text-sm text-slate-700">Open beide links en zoek de wedstrijd op nummer, team of datum.</p>
      </header>
      <nav aria-label="Testweergave" className="flex flex-wrap gap-2">
        {views.map(({ value, label, href }) => (
          <Link
            key={value}
            href={href}
            aria-current={audience === value ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-800 aria-[current=page]:border-emerald-700 aria-[current=page]:bg-emerald-50"
          >
            {label}
          </Link>
        ))}
      </nav>
      <KnvbMatchFormHandoff audience={audience} match={match} />
    </main>
  );
}
