"use client";

import { useMutation, useQueries, useQuery, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { refereeReviewApi } from "@/lib/referee/reviewApi";
import { RefereeOpenMatchCard } from "./RefereeOpenMatchCard";

type Tab = "beschikbaar" | "mijn" | "meldingen";
type ReviewResult = FunctionReturnType<typeof refereeReviewApi.getOwn>;
type ReviewStatus = NonNullable<ReviewResult>[number]["status"];
const reviewBatchSize = 100;
const ownPendingRequests: RequestForQueries = {
  pending: { query: refereeReviewApi.getOwnPending, args: {} },
};

interface AssignedMatch {
  id: string;
  teamId?: string;
  opponent: string;
  isHome: boolean;
  status: string;
  scheduledAt?: number;
  teamName: string;
  publicCode?: string;
}

function formatDate(timestamp?: number): string {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleString("nl-NL", {
    timeZone: "Europe/Amsterdam",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PendingApplications() {
  const { pending } = useQueries(ownPendingRequests);
  const result: FunctionReturnType<typeof refereeReviewApi.getOwnPending> | Error | undefined = pending;

  return (
    <section aria-label="Mijn aanmeldingen" className="space-y-2 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold text-slate-900">Mijn aanmeldingen</h2>
      {result === undefined ? (
        <p role="status" className="text-sm text-slate-600">Aanmeldingen laden…</p>
      ) : result instanceof Error ? (
        <p role="status" className="text-sm text-slate-600">Je aanmeldingen konden niet worden opgehaald.</p>
      ) : result === null ? (
        <p className="text-sm text-slate-600">Je account heeft geen toegang tot aanmeldingen.</p>
      ) : result.length === 0 ? (
        <p className="text-sm text-slate-600">Je hebt geen openstaande aanmeldingen.</p>
      ) : (
        <ul aria-label="Openstaande aanmeldingen" className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
          {result.map(({ matchId, teamName, opponent, isHome, scheduledAt }) => (
            <li key={matchId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-slate-900">
                  {isHome ? teamName : opponent} vs {isHome ? opponent : teamName}
                </p>
                <time dateTime={new Date(scheduledAt).toISOString()} className="text-xs text-slate-600">{formatDate(scheduledAt)}</time>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">Te beoordelen</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RefereeDashboard({
  refereeName,
  assignedMatches,
  viewingAsAdmin = false,
  ownRefereeView = false,
  toolbar,
  availability,
  onLogout,
}: {
  refereeName: string;
  assignedMatches: AssignedMatch[];
  viewingAsAdmin?: boolean;
  ownRefereeView?: boolean;
  toolbar?: ReactNode;
  availability?: ReactNode;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState<Tab>(viewingAsAdmin ? "mijn" : "beschikbaar");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  const eligible = useQuery(api.refereePool.listEligibleOpenMatches, {});
  const notifications = useQuery(api.refereeNotifications.listMyNotifications, {});
  const claimMatch = useMutation(api.refereePool.claimMatch);
  const submitReview = useMutation(refereeReviewApi.submit);
  const releaseMatch = useMutation(api.refereePool.releaseMatch);
  const markRead = useMutation(api.refereeNotifications.markNotificationRead);
  const markAllRead = useMutation(api.refereeNotifications.markAllNotificationsRead);

  const unread = notifications?.unreadCount ?? 0;
  const canActAsReferee = ownRefereeView && !viewingAsAdmin;
  const candidates = canActAsReferee && eligible?.isWindowOpen ? eligible.matches : undefined;
  const openCount = candidates?.length ?? 0;
  const reviewQueries = useMemo(() => {
    const ids = [...new Set(candidates?.map(({ id }) => id))].sort();
    const entries = [];
    for (let index = 0; index < ids.length; index += reviewBatchSize) {
      entries.push([`review-${index}`, {
        query: refereeReviewApi.getOwn, args: { matchIds: ids.slice(index, index + reviewBatchSize) },
      }] as const);
    }
    return Object.fromEntries(entries);
  }, [candidates]);
  const reviewResults = useQueries(reviewQueries);
  const reviewStates = new Map<Id<"matches">, ReviewStatus | "direct" | "loading" | "unavailable">();
  for (const [key, request] of Object.entries(reviewQueries)) {
    const result: ReviewResult | Error | undefined = reviewResults[key];
    const statuses = new Map(Array.isArray(result) ? result.map(({ matchId, status }) => [matchId, status]) : []);
    for (const id of request.args.matchIds) {
      reviewStates.set(id, Array.isArray(result) ? statuses.get(id) ?? "direct" : result === undefined ? "loading" : "unavailable");
    }
  }

  async function handleApplication(matchId: Id<"matches">) {
    const state = reviewStates.get(matchId);
    if (!canActAsReferee || inFlight.current || (state !== "direct" && state !== "open")) return;
    inFlight.current = true;
    setBusyId(matchId);
    setError("");
    try {
      if (state === "open") {
        await submitReview({ matchId });
      } else {
        await claimMatch({ matchId });
        setTab("mijn");
      }
    } catch (e) {
      setError(e instanceof ConvexError && typeof e.data === "string" ? e.data :
        e instanceof Error ? e.message : state === "open" ? "Aanmelden mislukt" : "Claimen mislukt");
    } finally {
      inFlight.current = false;
      setBusyId(null);
    }
  }

  async function handleRelease(matchId: Id<"matches">) {
    if (!canActAsReferee || inFlight.current) return;
    inFlight.current = true;
    setBusyId(matchId);
    setError("");
    try {
      await releaseMatch({ matchId });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Loslaten mislukt");
    } finally {
      inFlight.current = false;
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-gray-100 pb-8">
      <nav className="bg-gray-800 text-white px-4 py-2 sticky top-0 z-20">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onLogout}
            className="text-sm opacity-80 hover:opacity-100 min-h-[44px] px-2 -ml-2"
          >
            ← Uitloggen
          </button>
          <span className="bg-amber-400 text-gray-900 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
            Scheidsrechter
          </span>
        </div>
      </nav>

      <header className="bg-dia-black p-6 text-white text-center">
        <p className="text-sm opacity-80">Welkom</p>
        <h1 className="text-2xl font-bold">{refereeName}</h1>
        <p className="text-sm opacity-80 mt-1">
          {viewingAsAdmin
            ? "Alle wedstrijden dit seizoen"
            : eligible?.isWindowOpen
              ? "Claimronde is open"
              : "Geen open claimronde"}
        </p>
      </header>

      {(viewingAsAdmin || toolbar) && (
        <div className="max-w-lg mx-auto px-4 pt-4 space-y-3">
          {toolbar}
        </div>
      )}

      {availability && (
        <div className="max-w-lg mx-auto px-4 pt-4">{availability}</div>
      )}

      {canActAsReferee && (
        <div className="max-w-lg mx-auto px-4 pt-4"><PendingApplications /></div>
      )}

      <div className="max-w-lg mx-auto px-4 pt-4">
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 shadow-sm">
          {(
            [
              ["beschikbaar", `Beschikbaar${openCount ? ` (${openCount})` : ""}`],
              ["mijn", viewingAsAdmin ? "Wedstrijden" : "Mijn wedstrijden"],
              ["meldingen", `Meldingen${unread ? ` (${unread})` : ""}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold ${
                tab === key
                  ? "bg-dia-green text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        </div>
      )}

      <div className="max-w-lg mx-auto p-4 space-y-4">
        {tab === "beschikbaar" && !canActAsReferee && (
          <p className="rounded-xl bg-white p-4 text-sm text-slate-600">Open je eigen scheidsrechterweergave om wedstrijden te claimen of je aan te melden.</p>
        )}
        {tab === "beschikbaar" && canActAsReferee && (
          <>
            {eligible === undefined && (
              <p className="text-sm text-gray-500 text-center">Laden…</p>
            )}
            {eligible && !eligible.isWindowOpen && (
              <div className="bg-white rounded-xl shadow-md p-6 text-center space-y-2">
                <p className="text-gray-600">Er is nu geen open claimronde.</p>
                <p className="text-sm text-gray-400">
                  Zodra de club de ronde opent, zie je hier passende wedstrijden.
                </p>
              </div>
            )}
            {eligible?.isWindowOpen && eligible.matches.length === 0 && (
              <div className="bg-white rounded-xl shadow-md p-6 text-center space-y-2">
                <p className="text-gray-600">Geen passende open wedstrijden.</p>
                <p className="text-sm text-gray-400">
                  Check je kwalificatietags bij de club, of kijk later opnieuw.
                </p>
              </div>
            )}
            {candidates?.map((match) => (
              <RefereeOpenMatchCard
                key={match.id}
                match={match}
                state={reviewStates.get(match.id) ?? "unavailable"}
                busy={busyId === match.id}
                disabled={busyId !== null}
                onAction={() => void handleApplication(match.id)}
              />
            ))}
          </>
        )}

        {tab === "mijn" && (
          <>
            {assignedMatches.length === 0 ? (
              <div className="bg-white rounded-xl shadow-md p-6 text-center space-y-2">
                <p className="text-gray-500">
                  {viewingAsAdmin
                    ? "Geen wedstrijden voor deze filters."
                    : "Nog geen wedstrijden toegewezen."}
                </p>
                {!viewingAsAdmin && (
                  <p className="text-sm text-gray-400">
                    Claim er één onder Beschikbaar, of vraag de admin.
                  </p>
                )}
              </div>
            ) : (
              assignedMatches.map((match) => (
                <div key={match.id} className="rounded-xl bg-white shadow-md overflow-hidden">
                  <a
                    href={`/scheidsrechter/match/${match.id}`}
                    className="block px-4 py-4"
                  >
                    <p className="text-xs text-gray-500 mb-1">
                      {formatDate(match.scheduledAt)} · {match.status}
                    </p>
                    <p className="font-semibold text-gray-900">
                      {match.isHome ? match.teamName : match.opponent} vs{" "}
                      {match.isHome ? match.opponent : match.teamName}
                    </p>
                    <p className="text-xs text-dia-black mt-2">Tik om te openen →</p>
                  </a>
                  {match.status === "scheduled" && !viewingAsAdmin && (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() =>
                        void handleRelease(match.id as Id<"matches">)
                      }
                      className="w-full min-h-[44px] border-t border-slate-100 text-sm font-semibold text-slate-600 disabled:opacity-60"
                    >
                      Wedstrijd loslaten
                    </button>
                  )}
                </div>
              ))
            )}
          </>
        )}

        {tab === "meldingen" && (
          <>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void markAllRead({})}
                className="text-sm font-semibold text-dia-black min-h-[44px] px-2"
              >
                Alles gelezen
              </button>
            </div>
            {notifications === undefined && (
              <p className="text-sm text-gray-500 text-center">Laden…</p>
            )}
            {notifications?.notifications.length === 0 && (
              <p className="text-sm text-gray-500 text-center">Geen meldingen.</p>
            )}
            {notifications?.notifications.map((n) => (
              <button
                key={n._id}
                type="button"
                onClick={() => void markRead({ notificationId: n._id })}
                className={`w-full text-left rounded-xl border px-4 py-3 ${
                  n.readAt
                    ? "border-slate-200 bg-white text-slate-600"
                    : "border-dia-yellow-deep/40 bg-dia-green-light text-slate-900"
                }`}
              >
                <p className="text-sm font-medium">{n.body}</p>
                <p className="text-xs text-slate-400 mt-1">{formatDate(n.createdAt)}</p>
              </button>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
