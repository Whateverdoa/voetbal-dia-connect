import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import PresentMatchKleedkamerPage from "@/app/present/match/[code]/kleedkamer/page";
import PresentMatchTacticsPage from "@/app/present/match/[code]/tactiek/page";
import PresentTeamPage from "@/app/present/team/[slug]/page";

type ClerkSession = {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId?: string;
  sessionId?: string;
};

type SessionClient = {
  sessionId: string;
  close: () => void;
};

type Access = {
  authenticated?: boolean;
  refreshing?: boolean;
  roles?: string[];
  match?: typeof lineup | null;
  team?: typeof team | null;
};

const mocks = vi.hoisted(() => ({
  clerk: {} as ClerkSession,
  clients: [] as SessionClient[],
  accesses: new Map<string, Access>(),
  request: vi.fn(),
  replace: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  pathname: "",
  params: {} as { code?: string; slug?: string },
  search: new URLSearchParams(),
}));

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => mocks.clerk,
  useClerk: () => ({ signOut: mocks.signOut }),
  SignInButton: ({
    mode,
    forceRedirectUrl,
    children,
  }: {
    mode: string;
    forceRedirectUrl: string;
    children: ReactNode;
  }) => (
    <div onClick={() => mocks.signIn(mode, forceRedirectUrl)}>{children}</div>
  ),
}));

vi.mock("next/navigation", () => ({
  useParams: () => mocks.params,
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => mocks.search,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    userQueries: { getMyRoles: "roles" },
    presentationQueries: {
      getMatchPresentation: "match",
      getTeamPresentation: "team",
      getTeamDeckPublic: "deck",
    },
  },
}));

vi.mock("convex/react", async () => {
  const { createContext, useContext, useEffect } = await import("react");
  const Session = createContext<SessionClient | null>(null);
  const useSession = () => {
    const client = useContext(Session);
    if (!client) throw new Error("Missing scoped presentation client");
    return client;
  };

  return {
    ConvexReactClient: class {
      sessionId = mocks.clerk.sessionId ?? "";
      close = vi.fn();

      constructor() {
        mocks.clients.push(this);
      }
    },
    ConvexProvider: ({ client, children }: { client: SessionClient; children: ReactNode }) => {
      useEffect(() => () => {
        expect(client.close).not.toHaveBeenCalled();
      }, [client]);
      return <Session.Provider value={client}>{children}</Session.Provider>;
    },
    useConvexAuth: () => {
      const session = mocks.accesses.get(useSession().sessionId);
      return {
        isLoading: session?.authenticated === undefined,
        isAuthenticated: session?.authenticated === true,
        isRefreshing: session?.refreshing === true,
      };
    },
    useQuery: (query: "roles" | "match" | "team", args?: object | "skip") => {
      const { sessionId } = useSession();
      if (args === "skip") return undefined;
      mocks.request(sessionId, query, args);
      const access = mocks.accesses.get(sessionId);
      return query === "roles" ? (access?.roles && { roles: access.roles }) : access?.[query];
    },
  };
});

vi.mock("convex/react-clerk", async () => ({
  ConvexProviderWithClerk: (await import("convex/react")).ConvexProvider,
}));

vi.mock("@/components/presentation/PresentTacticsBoard", () => ({
  PresentTacticsBoard: ({ match, kiosk }: { match: typeof lineup | null; kiosk: boolean }) => (
    <div>{match ? `Opstelling ${match.publicCode} · ${kiosk ? "kiosk" : "studio"}` : "Kies een wedstrijd"}</div>
  ),
}));

vi.mock("@/components/tactics/TacticPitch", () => ({
  TacticPitch: ({ canEdit }: { canEdit: boolean }) => (
    <div>{canEdit ? "Tactiek bewerken" : "Tactiek bekijken"}</div>
  ),
}));

const lineup = {
  matchId: "native-demo",
  publicCode: "NATIVE",
  status: "live",
  teamId: "jo13-1",
  teamSlug: "dia-jo13-1",
  teamName: "DIA JO13-1",
  opponent: "Testtegenstander",
};
const team = {
  teamId: lineup.teamId,
  teamName: lineup.teamName,
  liveMatch: { publicCode: lineup.publicCode },
};

function signIn(sessionId: string, access?: Access, userId = sessionId) {
  mocks.clerk = { isLoaded: true, isSignedIn: true, userId, sessionId };
  if (access) mocks.accesses.set(sessionId, access);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_example");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "http://127.0.0.1:3210");
  mocks.clients.length = 0;
  mocks.accesses.clear();
  mocks.clerk = { isLoaded: false, isSignedIn: false };
  mocks.params = { code: "native" };
  mocks.pathname = "/present/match/native/kleedkamer";
  mocks.search = new URLSearchParams("tab=opstelling&kiosk=1");
});

describe("staff presentation routes", () => {
  it("preserves the iPhone's code, tab, and kiosk across sign-in, and gates queries on verified Convex and role", () => {
    const { rerender } = render(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Toegang controleren…")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();

    mocks.clerk = { isLoaded: true, isSignedIn: false };
    rerender(<PresentMatchKleedkamerPage />);
    fireEvent.click(screen.getByRole("button", { name: "Inloggen" }));
    expect(mocks.signIn).toHaveBeenCalledWith(
      "modal",
      "/present/match/native/kleedkamer?tab=opstelling&kiosk=1"
    );
    expect(mocks.clients).toHaveLength(0);
    expect(mocks.request).not.toHaveBeenCalled();

    signIn("own");
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Toegang controleren…")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();

    mocks.accesses.set("own", { authenticated: true });
    rerender(<PresentMatchKleedkamerPage />);
    expect(mocks.request).toHaveBeenCalledWith("own", "roles", {});
    expect(mocks.request).not.toHaveBeenCalledWith("own", "match", expect.anything());

    mocks.accesses.set("own", { authenticated: true, roles: ["coach"] });
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Opstelling laden…")).toBeVisible();
    expect(mocks.request).toHaveBeenCalledWith("own", "match", { publicCode: "NATIVE" });

    mocks.accesses.set("own", { authenticated: true, roles: ["coach"], match: lineup });
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Opstelling NATIVE · kiosk")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Tactiek" }));
    expect(mocks.replace).toHaveBeenCalledWith(
      "/present/match/native/kleedkamer?tab=tactiek&kiosk=1",
      { scroll: false }
    );
    mocks.search = new URLSearchParams("tab=tactiek&kiosk=1");
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Tactiek bekijken")).toBeVisible();
    expect(screen.queryByText("Tactiek bewerken")).toBeNull();
  });

  it("shows Admin studio, isolates account switches, denies mismatched Coach, and resets cleanly on signout", async () => {
    mocks.pathname = "/present/match/native/tactiek";
    mocks.search = new URLSearchParams("tab=tactiek");
    signIn("admin", { authenticated: true, roles: ["admin"], match: lineup });
    const { rerender } = render(<PresentMatchTacticsPage />);
    expect(screen.getByText("Tactiek bewerken")).toBeVisible();
    const adminClient = mocks.clients[0];

    signIn("other-coach");
    mocks.request.mockClear();
    rerender(<PresentMatchTacticsPage />);
    await waitFor(() => expect(adminClient.close).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Toegang controleren…")).toBeVisible();
    expect(screen.queryByText("DIA JO13-1 vs Testtegenstander")).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();

    mocks.accesses.set("other-coach", { authenticated: true, roles: ["coach"], match: null });
    rerender(<PresentMatchTacticsPage />);
    expect(screen.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
    expect(mocks.request).toHaveBeenCalledWith("other-coach", "match", { publicCode: "NATIVE" });
    fireEvent.click(screen.getByRole("button", { name: "Wissel van account" }));
    expect(mocks.signOut).toHaveBeenCalledWith({ redirectUrl: "/present/match/native/tactiek?tab=tactiek" });

    mocks.clerk = { isLoaded: true, isSignedIn: false };
    mocks.request.mockClear();
    rerender(<PresentMatchTacticsPage />);
    await waitFor(() => expect(mocks.clients[1].close).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Inloggen" })).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("holds the pinned match until its team is authorized and rejects a different team's result", () => {
    mocks.pathname = "/present/team/dia-jo13-1";
    mocks.params = { slug: "dia-jo13-1" };
    mocks.search = new URLSearchParams("code=NATIVE&tab=opstelling&kiosk=1");
    const verifiedCoach = { authenticated: true, roles: ["coach"] };
    signIn("coach", verifiedCoach);

    const { rerender } = render(<PresentTeamPage />);
    expect(mocks.request).toHaveBeenCalledWith("coach", "team", { teamSlug: "dia-jo13-1" });
    expect(mocks.request).not.toHaveBeenCalledWith("coach", "match", expect.anything());

    mocks.accesses.set("coach", { ...verifiedCoach, team: null });
    rerender(<PresentTeamPage />);
    expect(screen.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalledWith("coach", "match", expect.anything());

    mocks.accesses.set("coach", { ...verifiedCoach, team });
    rerender(<PresentTeamPage />);
    expect(mocks.request).toHaveBeenCalledWith("coach", "match", { publicCode: "NATIVE" });

    mocks.accesses.set("coach", { ...verifiedCoach, team, match: { ...lineup, teamId: "another-team" } });
    rerender(<PresentTeamPage />);
    expect(screen.getByText("Deze wedstrijd is niet beschikbaar voor dit team en account.")).toBeVisible();
    expect(screen.queryByText("Testtegenstander", { exact: false })).toBeNull();

    mocks.accesses.set("coach", { ...verifiedCoach, team, match: lineup });
    rerender(<PresentTeamPage />);
    expect(screen.getByText("Opstelling NATIVE · kiosk")).toBeVisible();
  });

  it("hides private data during rejected-token refresh and for non-staff or unverified connections", () => {
    signIn("staff", { authenticated: true, roles: ["coach"], match: lineup });
    const { rerender } = render(<PresentMatchKleedkamerPage />);
    expect(screen.getByText("Opstelling NATIVE · kiosk")).toBeVisible();

    mocks.request.mockClear();
    mocks.accesses.set("staff", { authenticated: true, refreshing: true, roles: ["coach"], match: lineup });
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.queryByText("Opstelling NATIVE · kiosk")).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();

    mocks.accesses.set("staff", { authenticated: false, roles: ["coach"], match: lineup });
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();

    mocks.accesses.set("staff", { authenticated: true, roles: ["referee"], match: lineup });
    rerender(<PresentMatchKleedkamerPage />);
    expect(screen.getByRole("heading", { name: "Geen toegang" })).toBeVisible();
    expect(mocks.request).toHaveBeenCalledWith("staff", "roles", {});
    expect(mocks.request).not.toHaveBeenCalledWith("staff", "match", expect.anything());
  });
});
