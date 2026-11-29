"use client";

import { useConvexConnectionState, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { LiveMatch } from "@/components/live";
import type { MatchData } from "@/components/live";

export default function LiveMatchPage() {
  const params = useParams<{ code: string }>();
  const code = params.code.toUpperCase();
  return <LiveMatchForCode key={code} code={code} />;
}

function LiveMatchForCode({ code }: { code: string }) {
  const match = useQuery(api.matches.getByPublicCode, { code });
  const { isWebSocketConnected } = useConvexConnectionState();
  const [lastResult, setLastResult] = useState<MatchData | null | undefined>(match);

  // Undefined is temporary. A null result clears the previous match for this code.
  if (match !== undefined && match !== lastResult) {
    setLastResult(match);
  }
  const visibleMatch = match === undefined ? lastResult : match;

  if (visibleMatch === undefined) {
    return <LoadingScreen />;
  }

  if (visibleMatch === null) {
    return <NotFoundScreen code={code} />;
  }

  return <LiveMatch match={visibleMatch} code={code} isConnected={isWebSocketConnected} />;
}

function LoadingScreen() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-dia-black">
      <div className="text-center text-white">
        <div className="w-12 h-12 border-4 border-white border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="mt-4">Wedstrijd laden...</p>
      </div>
    </main>
  );
}

function NotFoundScreen({ code }: { code: string }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
      <div className="text-center max-w-sm">
        <div className="text-6xl mb-4">🔍</div>
        <h1 className="text-xl font-bold mb-2">Wedstrijd niet gevonden</h1>
        <p className="text-gray-500 mb-6">
          Code <span className="font-mono font-bold">{code}</span> bestaat niet
          of is verlopen.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-dia-green text-white rounded-lg font-medium"
        >
          Andere code invoeren
        </Link>
      </div>
    </main>
  );
}
