import { TeamLogo } from "@/components/TeamLogo";

export type BoardMatch = {
  id: string;
  team: string;
  opponent: string;
  clubLogoUrl?: string | null;
  opponentLogoUrl?: string | null;
  time: string;
  field: string;
  isHome: boolean;
  state: "scheduled" | "live" | "halftime" | "finished";
  score: string | null;
  href?: string;
};

export const matchStatus = {
  scheduled: { label: "Gepland", color: "text-[#D2DCD3]" },
  live: { label: "Live", color: "text-[#B1DF81]" },
  halftime: { label: "Rust", color: "text-[#FFAD68]" },
  finished: { label: "Afgelopen", color: "text-[#B6C5B9]" },
} satisfies Record<BoardMatch["state"], { label: string; color: string }>;

// The text name already identifies the club to screen readers.
export function BoardClub({ name, logoUrl, tv = false }: { name: string; logoUrl?: string | null; tv?: boolean }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 align-middle sm:gap-3">
      <span aria-hidden="true" className="flex shrink-0 [&>span]:bg-transparent! [&>span]:text-[#B6C5B9]!">
        <TeamLogo teamName={name} logoUrl={logoUrl} className={
          tv ? "h-[clamp(1.25rem,3vw,3rem)]! w-[clamp(1.25rem,3vw,3rem)]!" : ""
        } />
      </span>
      <span className="min-w-0 break-words">{name}</span>
    </span>
  );
}

type Props = { matches: BoardMatch[]; dateLabel: string; isDemo?: boolean; page: number; notice?: string };
export const tvPageSize = 6;

export function MatchdayTv({ matches, dateLabel, isDemo, page, notice }: Props) {
  const pageCount = Math.max(1, Math.ceil(matches.length / tvPageSize));
  const index = page % pageCount;
  const visible = matches.slice(index * tvPageSize, (index + 1) * tvPageSize);
  return (
    <main className="min-h-dvh bg-[#091711] px-[clamp(1rem,4vw,5rem)] py-[clamp(1rem,4vh,3.5rem)] text-[#F3F0E6]">
      <header className="mb-[clamp(1rem,3vh,2.5rem)] flex flex-wrap items-end justify-between gap-4 border-b border-[#476457] pb-[clamp(.65rem,2vh,1.75rem)]">
        <div>
          <p className="mb-1 text-[clamp(.8rem,1.3vw,1.4rem)] font-bold uppercase tracking-[.2em] text-[#B1DF81]">DIA Live · Kantine</p>
          <h1 className="text-[clamp(2rem,4.7vw,5.25rem)] font-black leading-none tracking-[-.045em]">Wedstrijddag</h1>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          {isDemo && <p className="text-sm font-bold uppercase tracking-[.11em] text-[#B1DF81]">Preview · voorbeelddata</p>}
          <p className="text-[clamp(1.05rem,2.1vw,2.4rem)] font-semibold leading-tight">{dateLabel}</p>
        </div>
      </header>
      {notice && <p role="status" className="mb-4 text-[clamp(1rem,1.6vw,1.8rem)] font-semibold text-[#FFAD68]">{notice}</p>}
      {visible.length === 0 ? (
        <section className="border-y border-[#476457] py-[clamp(1.5rem,9vh,7rem)]">
          <h2 className="text-[clamp(1.7rem,3.6vw,4rem)] font-bold tracking-tight">{notice ?? "Geen wedstrijden op het bord"}</h2>
          {!notice && <p className="mt-3 text-[clamp(1rem,1.8vw,2rem)] text-[#B6C5B9]">Er staat geen thuisprogramma op dit bord.</p>}
        </section>
      ) : (
        <>
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">DIA-wedstrijdprogramma, {dateLabel}</caption>
            <colgroup><col className="w-[11%]" /><col className="w-[22%]" /><col className="w-[25%]" /><col className="w-[15%]" /><col className="w-[13%]" /><col className="w-[14%]" /></colgroup>
            <thead className="border-b border-[#759183] text-[clamp(.7rem,1.12vw,1.25rem)] uppercase tracking-[.12em] text-[#B6C5B9]">
              <tr>
                <th scope="col" className="pb-2 pr-2 font-semibold">Tijd</th>
                <th scope="col" className="pb-2 pr-2 font-semibold">DIA-team</th>
                <th scope="col" className="pb-2 pr-2 font-semibold">Tegenstander</th>
                <th scope="col" className="pb-2 pr-2 font-semibold">Veld</th>
                <th scope="col" className="pb-2 pr-2 text-center font-semibold">Stand</th>
                <th scope="col" className="pb-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="text-[clamp(.95rem,2.12vw,2.55rem)] leading-tight">
              {visible.map((match) => (
                <tr key={match.id} className="border-b border-[#476457]">
                  <td className="py-[clamp(.65rem,1.8vh,1.6rem)] pr-2 font-bold tabular-nums">{match.time}</td>
                  <th scope="row" className="break-words pr-2 font-bold"><BoardClub name={match.team} logoUrl={match.clubLogoUrl} tv /></th>
                  <td className="break-words pr-2 font-medium"><BoardClub name={match.opponent} logoUrl={match.opponentLogoUrl} tv /></td>
                  <td className="break-words pr-2 text-[.8em] font-semibold text-[#D2DCD3]">{match.field || "—"}</td>
                  <td className="pr-2 text-center font-black tabular-nums">{match.score ?? "—"}</td>
                  <td className={"text-right text-[.63em] font-black uppercase tracking-wide " + matchStatus[match.state].color}>{matchStatus[match.state].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <footer className="mt-3 flex flex-wrap justify-between gap-2 text-[clamp(.85rem,1.2vw,1.3rem)] font-medium text-[#B6C5B9]">
            <p>{matches.length} {matches.length === 1 ? "wedstrijd" : "wedstrijden"} · thuis</p>
            {pageCount > 1 && <p>Scherm {index + 1} / {pageCount}</p>}
          </footer>
        </>
      )}
    </main>
  );
}
