"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import Link from "next/link";
import { CalendarRange, Ellipsis, Lock, Settings2, Shield, UserCog, Users } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { AssignmentBoard } from "./AssignmentBoard";
import { AssignmentReviewQueue } from "./AssignmentReviewQueue";
import { CoachesTab } from "./CoachesTab";
import { PlayersTab } from "./PlayersTab";
import { RefereesTab } from "./RefereesTab";
import { TeamsTab } from "./TeamsTab";

type AdminView = "toewijzing" | "te-beoordelen" | "beheer";
type ManagementTab = "teams" | "spelers" | "coaches" | "scheidsrechters" | "setup";

/** Horizontal shell: wider than `max-w-7xl` for desktop spreadsheet-style admin. */
const ADMIN_PAGE_SHELL =
  "mx-auto w-full max-w-[min(100%,100rem)] px-4 md:px-6";

function WorkspaceToggle({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 items-center justify-center rounded-lg px-2.5 text-sm font-semibold transition sm:px-4 ${
        active
          ? "bg-dia-green text-white"
          : "bg-white text-slate-600 hover:bg-slate-100"
      }`}
    >
      {label}
    </button>
  );
}

function ManagementButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
        active
          ? "border-dia-green bg-dia-green-light text-dia-black"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export function AdminWorkspace({ onLogout }: { onLogout: () => void }) {
  const [activeView, setActiveView] = useState<AdminView>("toewijzing");
  const [managementTab, setManagementTab] = useState<ManagementTab>("teams");
  const clubs = useQuery(api.admin.listClubs);
  const teams = useQuery(api.admin.listAllTeams);
  const firstClubId = clubs?.[0]?._id as Id<"clubs"> | null;

  return (
    <main className="min-h-dvh min-w-0 bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className={`flex min-w-0 flex-wrap items-center justify-between gap-2 py-1.5 ${ADMIN_PAGE_SHELL}`}>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-sm font-semibold text-slate-900">Admin</h1>
            <nav className="flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5" aria-label="Adminwerkplek">
              <WorkspaceToggle
                active={activeView === "toewijzing"}
                label="Toewijzing"
                onClick={() => setActiveView("toewijzing")}
              />
              <WorkspaceToggle
                active={activeView === "te-beoordelen"}
                label="Te beoordelen"
                onClick={() => setActiveView("te-beoordelen")}
              />
              <WorkspaceToggle
                active={activeView === "beheer"}
                label="Beheer"
                onClick={() => setActiveView("beheer")}
              />
            </nav>
          </div>
          <details className="relative sm:hidden">
            <summary aria-label="Adminmenu" className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 text-slate-600 [&::-webkit-details-marker]:hidden">
              <Ellipsis size={20} aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full z-40 mt-1 grid w-32 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
              <Link href="/" className="flex min-h-11 items-center rounded-md px-2.5 text-sm text-slate-700 hover:bg-slate-100">
                Home
              </Link>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-11 rounded-md px-2.5 text-left text-sm text-slate-700 hover:bg-slate-100"
              >
                Uitloggen
              </button>
            </div>
          </details>
          <div className="hidden items-center gap-4 sm:flex">
            <Link href="/" className="hidden min-h-11 items-center text-sm text-slate-600 hover:underline sm:inline-flex">
              Home
            </Link>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-11 text-sm font-medium text-slate-600 hover:underline"
            >
              Uitloggen
            </button>
          </div>
        </div>
      </header>

      <div className={`min-w-0 py-3 sm:py-5 ${ADMIN_PAGE_SHELL}`}>
        <div className="min-w-0">
          {activeView === "toewijzing" ? (
            <AssignmentBoard />
          ) : activeView === "te-beoordelen" ? (
            <AssignmentReviewQueue />
          ) : (
            <section className="space-y-5 rounded-[32px] border border-slate-200 bg-white p-5 shadow-sm md:p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Beheer</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">Basisgegevens onderhouden</h3>
              </div>

              <div className="flex flex-wrap gap-2">
                <ManagementButton
                  active={managementTab === "teams"}
                  icon={<Shield size={16} />}
                  label="Teams"
                  onClick={() => setManagementTab("teams")}
                />
                <ManagementButton
                  active={managementTab === "spelers"}
                  icon={<Users size={16} />}
                  label="Spelers"
                  onClick={() => setManagementTab("spelers")}
                />
                <ManagementButton
                  active={managementTab === "coaches"}
                  icon={<UserCog size={16} />}
                  label="Coaches"
                  onClick={() => setManagementTab("coaches")}
                />
                <ManagementButton
                  active={managementTab === "scheidsrechters"}
                  icon={<CalendarRange size={16} />}
                  label="Scheidsrechters"
                  onClick={() => setManagementTab("scheidsrechters")}
                />
                <ManagementButton
                  active={managementTab === "setup"}
                  icon={<Settings2 size={16} />}
                  label="Setup"
                  onClick={() => setManagementTab("setup")}
                />
              </div>

              <div className="rounded-3xl border border-slate-200 bg-slate-50/70 p-4 md:p-5">
                {managementTab === "teams" && (
                  <div>
                    <h4 className="mb-4 text-lg font-semibold text-slate-900">Teams beheren</h4>
                    {clubs === undefined ? (
                      <p className="text-sm text-slate-500">Clubs laden...</p>
                    ) : clubs.length === 0 ? (
                      <p className="text-sm text-slate-500">Geen clubs gevonden. Gebruik Setup om seed-data te laden.</p>
                    ) : (
                      <TeamsTab clubId={firstClubId} />
                    )}
                  </div>
                )}

                {managementTab === "spelers" && (
                  <div>
                    <h4 className="mb-4 text-lg font-semibold text-slate-900">Spelers beheren</h4>
                    <PlayersTab teams={teams} />
                  </div>
                )}

                {managementTab === "coaches" && (
                  <div>
                    <h4 className="mb-4 text-lg font-semibold text-slate-900">Coaches beheren</h4>
                    <CoachesTab teams={teams} />
                  </div>
                )}

                {managementTab === "scheidsrechters" && (
                  <div>
                    <h4 className="mb-4 text-lg font-semibold text-slate-900">Scheidsrechters beheren</h4>
                    <RefereesTab />
                  </div>
                )}

                {managementTab === "setup" && <SetupPanel />}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

function SetupPanel() {
  return (
    <div>
      <h4 className="mb-4 text-lg font-semibold text-slate-900">Setup & seed-data</h4>
      <p className="mb-4 text-sm text-slate-600">
        Seed DIA met teams, spelers, coaches, scheidsrechters en wedstrijden. Deze setup is idempotent.
      </p>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Lock size={16} />
          Seed via terminal
        </div>
        <code className="mt-3 block rounded-2xl bg-slate-900 px-4 py-3 text-sm text-slate-50">
          npx convex run seed:init
        </code>
        <div className="mt-4 space-y-1 text-sm text-slate-600">
          <p>DIA club met teams</p>
          <p>Spelers, coaches en scheidsrechters</p>
          <p>Voorbeeldwedstrijden met toewijzingen</p>
        </div>
      </div>
    </div>
  );
}
