"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ConvexProvider, ConvexReactClient, useConvexConnectionState, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { activeSeasonKey } from "@/lib/season";
import { BoardClub, boardSides, MatchdayTv, matchStatus, tvPageCount, type BoardMatch } from "@/components/matchday-board/MatchdayTv";

const clubZone = "Europe/Amsterdam";
const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: clubZone, year: "numeric", month: "2-digit", day: "2-digit" });
const longDate = new Intl.DateTimeFormat("nl-NL", { timeZone: clubZone, weekday: "long", day: "numeric", month: "long" });
const localTime = new Intl.DateTimeFormat("nl-NL", { timeZone: clubZone, hour: "2-digit", minute: "2-digit" });
const rank: Record<BoardMatch["state"], number> = { live: 0, halftime: 0, scheduled: 1, finished: 2 };
// NBSP gives the two scores breathing room without letting them wrap on TV.
const formatBoardScore = (home: number, away: number) => home + "\u00A0–\u00A0" + away;
const demoMatches: BoardMatch[] = [
  { id: "1", team: "DIA JO13-2", opponent: "VV Bavel JO13-2", time: "09:30", field: "Veld 2", isHome: true, state: "live", score: formatBoardScore(2, 1) },
  { id: "7", team: "DIA JO14-1", opponent: "UVV’40 JO14-1", time: "10:30", field: "Uit", isHome: false, state: "live", score: formatBoardScore(1, 2) },
  { id: "2", team: "DIA JO15-1", opponent: "Baronie JO15-1", time: "09:45", field: "Veld 1", isHome: true, state: "halftime", score: formatBoardScore(0, 0) },
  { id: "3", team: "DIA JO11-1", opponent: "JEKA JO11-1", time: "11:00", field: "Veld 3A", isHome: true, state: "scheduled", score: null },
  { id: "4", team: "DIA JO17-1", opponent: "Boeimeer JO17-1", time: "11:30", field: "Veld 1", isHome: true, state: "scheduled", score: null },
  { id: "5", team: "DIA JO19-1", opponent: "Beek Vooruit JO19-1", time: "12:15", field: "Veld 2", isHome: true, state: "scheduled", score: null },
  { id: "6", team: "DIA JO10-2", opponent: "SV Voorbeeld", time: "08:45", field: "Veld 3B", isHome: true, state: "finished", score: formatBoardScore(3, 2) },
];
const url = process.env.NEXT_PUBLIC_CONVEX_URL;
const client = url ? new ConvexReactClient(url) : null;

function Board({ matches, dateLabel, tv, demo, notice, includeAway = false }: { matches: BoardMatch[]; dateLabel: string; tv: boolean; demo?: boolean; notice?: string; includeAway?: boolean }) {
  const [filter, setFilter] = useState<"all" | "home" | "away">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const tvMatches = includeAway ? matches : matches.filter((match) => match.isHome);
  const pages = tvPageCount(tvMatches);
  useEffect(() => {
    if (!tv || pages <= 1) return;
    const timer = window.setInterval(() => setPage((value) => value + 1), 18000);
    return () => window.clearInterval(timer);
  }, [tv, pages]);

  if (tv) return <MatchdayTv matches={tvMatches} dateLabel={dateLabel} isDemo={demo} page={page} notice={notice} includeAway={includeAway} />;
  const needle = search.trim().toLocaleLowerCase("nl");
  const visible = matches.filter((m) =>
    (filter === "all" || (filter === "home" ? m.isHome : !m.isHome)) &&
    (!needle || (m.team + " " + m.opponent + " " + m.field).toLocaleLowerCase("nl").includes(needle)),
  );
  const playing = visible.filter((m) => m.state === "live" || m.state === "halftime");
  return (
    <main className="min-h-dvh bg-[#091711] px-4 py-8 text-[#F3F0E6] sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="relative flex flex-wrap items-end justify-between gap-5 overflow-hidden border-b border-[#476457] border-l-4 border-l-[#B1DF81] bg-[#142A1E] px-5 py-5 sm:px-7 sm:py-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 size-96 rounded-full border border-[#345342]" />
          <div className="relative">
            <p className="mb-2 text-xs font-black uppercase tracking-[.22em] text-[#B1DF81]">DIA Live · Programma</p>
            <h1 className="text-5xl font-black leading-none tracking-[-.055em] sm:text-7xl">Wedstrijddag</h1>
            <p className="mt-3 text-lg capitalize text-[#D2DCD3]">{dateLabel}</p>
          </div>
          <div className="relative flex flex-wrap items-center gap-3">
            {demo && <span className="text-xs font-bold uppercase tracking-widest text-[#B1DF81]">Preview · voorbeelddata</span>}
            <Link href={"/wedstrijddag?scherm=tv" + (demo ? "&demo=1" : "")} className="border border-[#B1DF81] px-4 py-3 text-sm font-bold text-[#B1DF81] hover:bg-[#192D21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B1DF81]">Tv · thuis ↗</Link>
            <Link href={"/wedstrijddag?scherm=tv&locatie=alles" + (demo ? "&demo=1" : "")} className="border border-[#759183] px-4 py-3 text-sm font-bold text-[#F3F0E6] hover:bg-[#192D21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B1DF81]">Tv · thuis &amp; uit ↗</Link>
          </div>
        </header>
        {notice && <p role="status" className="mt-5 text-[#FFAD68]">{notice}</p>}
        <div className="my-5 flex flex-wrap items-end justify-between gap-4">
          <label className="grid gap-1 text-xs font-semibold text-[#D2DCD3]">Zoek team, tegenstander of veld
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="min-h-11 w-64 max-w-full border border-[#759183] bg-transparent px-3 text-base text-[#F3F0E6] focus-visible:outline-2 focus-visible:outline-[#B1DF81]" />
          </label>
          <div aria-label="Thuis of uit" role="group" className="flex gap-1">
            {(["all", "home", "away"] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={"min-h-11 border border-[#759183] px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#B1DF81] " + (filter === value ? "bg-[#B1DF81] text-[#091711]" : "hover:bg-[#192D21]")}>{value === "all" ? "Alles" : value === "home" ? "Thuis" : "Uit"}</button>)}
          </div>
        </div>
        {playing.length > 0 && <section aria-label="Nu op het veld" className="my-5 border-y border-[#476457] py-3">
          <h2 className="mb-2 text-xs font-black uppercase tracking-[.18em] text-[#B1DF81]">Nu op het veld</h2>
          <div className="grid gap-2 md:grid-cols-2">{playing.slice(0, 2).map((m) => {
            const [home, away] = boardSides(m);
            return <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-l-2 border-[#759183] bg-[#142A1E] p-3 text-sm font-semibold">
              <div><BoardClub {...home} /></div>
              <div className="text-center"><p className={"text-[10px] font-black uppercase tracking-widest " + matchStatus[m.state].color}>{matchStatus[m.state].label}</p><p className="whitespace-nowrap text-2xl font-black tabular-nums">{m.score ?? "—"}</p></div>
              <div><BoardClub {...away} /></div>
            </div>;
          })}</div>
        </section>}
        {visible.length === 0 ? <p className="border-y border-[#476457] py-10 text-lg text-[#D2DCD3]">{notice ?? (matches.length ? "Geen wedstrijden bij deze selectie." : "Geen wedstrijden op het bord.")}</p> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <caption className="sr-only">DIA-wedstrijdprogramma, {dateLabel}</caption>
              <thead className="border-b border-[#759183] text-xs uppercase tracking-widest text-[#B6C5B9]"><tr>{["Tijd", "Wedstrijd", "Veld", "Stand", "Status"].map((heading) => <th key={heading} scope="col" className="whitespace-nowrap px-3 pb-3 first:pl-0">{heading}</th>)}</tr></thead>
              <tbody>
                {visible.map((m) => {
                  const [home, away] = boardSides(m);
                  const names = <span className="inline-flex flex-wrap items-center gap-2">
                    <BoardClub {...home} /><span aria-hidden="true">–</span><BoardClub {...away} />
                  </span>;
                  return <tr key={m.id} className="border-b border-[#476457] hover:bg-[#12251A]">
                    <td className="py-4 pr-3 font-bold tabular-nums">{m.time}</td>
                    <th scope="row" className="px-3 text-base font-semibold">{m.href ? <Link className="underline decoration-[#759183] underline-offset-4 hover:text-[#B1DF81] focus-visible:outline-2 focus-visible:outline-[#B1DF81]" href={m.href}>{names}</Link> : names}</th>
                    <td className="px-3 text-[#D2DCD3]">{m.field}</td>
                    <td className="whitespace-nowrap px-3 text-xl font-black tabular-nums">{m.score ?? "—"}</td>
                    <td className={"whitespace-nowrap px-3 text-xs font-bold uppercase tracking-wider " + matchStatus[m.state].color}>{matchStatus[m.state].label}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>}
      </div>
    </main>
  );
}

function LiveBoard({ tv, includeAway }: { tv: boolean; includeAway: boolean }) {
  const connection = useConvexConnectionState();
  const [now, setNow] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    const clock = window.setInterval(refresh, 30000);
    const timeout = window.setTimeout(() => setWaiting(true), 5000);
    return () => { window.clearInterval(clock); window.clearTimeout(timeout); };
  }, []);
  const rows = useQuery(api.matches.listPublicMatches, now === null ? "skip" : { seasonKey: activeSeasonKey() });
  if (now === null || rows === undefined) return <Board tv={tv} includeAway={includeAway} matches={[]} dateLabel="Programma" notice={waiting && !connection.isWebSocketConnected ? "Geen verbinding met het wedstrijdprogramma." : "Wedstrijdprogramma laden…"} />;

  type Row = typeof rows[number];
  const hasTime = (r: Row): r is Row & { scheduledAt: number } =>
    typeof r.scheduledAt === "number" && Number.isFinite(r.scheduledAt);
  const known = rows.filter(hasTime).filter((r) =>
    /\bDIA\b/i.test(r.clubName) || /^DIA(?:\s|$)/i.test(r.teamName),
  ).filter((r) => !tv || includeAway || r.isHome);
  const today = localDay.format(now);
  const todayRows = known.filter((r) => localDay.format(r.scheduledAt) === today);
  const next = known.filter((r) => r.scheduledAt > now && r.status === "scheduled")
    .sort((a, b) => a.scheduledAt - b.scheduledAt)[0];
  const date = todayRows.length || !next ? now : next.scheduledAt;
  const day = localDay.format(date);
  const source = todayRows.length ? todayRows : next ? known.filter((r) => localDay.format(r.scheduledAt) === day && r.status === "scheduled") : [];
  const matches = source.flatMap((r): BoardMatch[] => {
    const state = r.status;
    if (state !== "scheduled" && state !== "live" && state !== "halftime" && state !== "finished") return [];
    return [{
      id: r._id, team: r.teamName, opponent: r.opponent, time: localTime.format(r.scheduledAt),
      clubLogoUrl: r.clubLogoUrl ?? r.teamLogoUrl, opponentLogoUrl: r.opponentLogoUrl,
      field: r.isHome ? (r.venueField ?? "—") : "Uit", state, isHome: r.isHome,
      score: state === "scheduled" ? null : formatBoardScore(r.homeScore, r.awayScore),
      href: r.publicCode ? "/live/" + encodeURIComponent(r.publicCode) : undefined,
    }];
  }).sort((a, b) => rank[a.state] - rank[b.state] || a.time.localeCompare(b.time));
  return <Board tv={tv} includeAway={includeAway} matches={matches} dateLabel={(day === today ? "Vandaag · " : "Volgend programma · ") + longDate.format(date)} notice={!connection.isWebSocketConnected ? "Verbinding weggevallen · laatst ontvangen programma" : undefined} />;
}

function MatchdayPageContent() {
  const params = useSearchParams();
  const tv = params.get("scherm") === "tv";
  const includeAway = tv && params.get("locatie") === "alles";
  const demo = params.get("demo") === "1";
  if (demo) return <>
    <Board tv={tv} includeAway={includeAway} matches={demoMatches} dateLabel="Zaterdag · voorbeelddag" demo />
    {params.get("sponsor") === "1" && <aside aria-label="Voorbeeld sponsorvermelding" className="fixed bottom-0 right-[4vw] max-w-[92vw] border-t border-[#476457] bg-[#091711] px-3 py-1 text-[clamp(.65rem,1.05vw,1.125rem)] font-medium text-[#B6C5B9]">Met dank aan onze wedstrijdsponsor · voorbeeld</aside>}
  </>;
  if (!client) return <Board tv={tv} includeAway={includeAway} matches={[]} dateLabel="Programma" notice="Geen wedstrijdfeed ingesteld voor deze preview." />;
  return <ConvexProvider client={client}><LiveBoard tv={tv} includeAway={includeAway} /></ConvexProvider>;
}

export default function MatchdayPage() {
  return <Suspense fallback={<div className="min-h-dvh bg-[#091711] p-8 text-[#F3F0E6]">Wedstrijddag laden…</div>}><MatchdayPageContent /></Suspense>;
}
