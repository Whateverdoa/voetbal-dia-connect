"use client";

import { SignInButton, useAuth, useClerk } from "@clerk/nextjs";
import { ConvexReactClient, useConvexAuth, useQuery } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { PresentationShell } from "@/components/presentation/PresentationShell";
import { canPresentTactics } from "@/lib/auth/roles";
import { useAuthForConvex } from "@/lib/auth/useAuthForConvex";

const accountButton =
  "inline-flex min-h-[48px] items-center rounded-xl bg-dia-green px-5 py-3 font-semibold text-white";

export function PresentationAccessDenied({ body }: { body: string }) {
  const { signOut } = useClerk();
  const returnTo = usePresentationReturnPath();

  return (
    <PresentationShell title="Geen toegang">
      <p className="text-slate-400 text-center py-8">{body}</p>
      <div className="flex justify-center">
        <button
          type="button"
          className={accountButton}
          onClick={() => void signOut({ redirectUrl: returnTo })}
        >
          Wissel van account
        </button>
      </div>
    </PresentationShell>
  );
}

function usePresentationReturnPath() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return query ? `${pathname}?${query}` : pathname;
}

function StaffAccessLoading() {
  return (
    <PresentationShell title="Laden…">
      <p className="text-slate-400">Toegang controleren…</p>
    </PresentationShell>
  );
}

function PresentationSignIn() {
  const returnTo = usePresentationReturnPath();

  return (
    <PresentationShell title="Inloggen voor Presenteren">
      <p className="text-slate-400 text-center py-8">
        Log in met je Coach- of Admin-account om deze presentatie te openen.
      </p>
      <div className="flex justify-center">
        <SignInButton mode="modal" forceRedirectUrl={returnTo}>
          <button type="button" className={accountButton}>
            Inloggen
          </button>
        </SignInButton>
      </div>
    </PresentationShell>
  );
}

export function StaffPresentationGate({ children }: { children: ReactNode }) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !convexUrl) {
    return (
      <PresentationShell title="Presenteren niet beschikbaar">
        <p className="text-slate-400">Inloggen is in deze omgeving niet beschikbaar.</p>
      </PresentationShell>
    );
  }

  return (
    <ClerkPresentationGate convexUrl={convexUrl}>
      {children}
    </ClerkPresentationGate>
  );
}

function ClerkPresentationGate({
  convexUrl,
  children,
}: {
  convexUrl: string;
  children: ReactNode;
}) {
  const { isLoaded, isSignedIn, userId, sessionId } = useAuth();
  if (!isLoaded) return <StaffAccessLoading />;
  if (!isSignedIn) return <PresentationSignIn />;
  if (!userId || !sessionId) return <StaffAccessLoading />;

  return (
    <PresentationSession key={`${userId}:${sessionId}`} convexUrl={convexUrl}>
      {children}
    </PresentationSession>
  );
}

function PresentationSession({
  convexUrl,
  children,
}: {
  convexUrl: string;
  children: ReactNode;
}) {
  const [client, setClient] = useState<ConvexReactClient>();

  useEffect(() => {
    // Bind cached private results and live subscriptions to this Clerk session.
    const sessionClient = new ConvexReactClient(convexUrl);
    setClient(sessionClient);
    return () => {
      // Let the nested provider clear auth and unsubscribe before closing its client.
      queueMicrotask(() => { void sessionClient.close(); });
    };
  }, [convexUrl]);

  if (!client) return <StaffAccessLoading />;
  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuthForConvex}>
      <PresentationRoleGate>{children}</PresentationRoleGate>
    </ConvexProviderWithClerk>
  );
}

function PresentationRoleGate({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated, isRefreshing } = useConvexAuth();
  const verified = !isLoading && isAuthenticated && !isRefreshing;
  const access = useQuery(api.userQueries.getMyRoles, verified ? {} : "skip");

  if (isLoading || isRefreshing || (verified && access === undefined)) {
    return <StaffAccessLoading />;
  }
  if (!verified || !canPresentTactics(access?.roles ?? [])) {
    return (
      <PresentationAccessDenied body="Presenteren is alleen voor coaches en admins met toegang tot dit team." />
    );
  }
  return children;
}
