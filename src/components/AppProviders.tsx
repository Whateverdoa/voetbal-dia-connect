"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";
import { wedstrijdzakenPilotPath } from "@/lib/wedstrijdzakenPilot";
import { ConvexClientProvider } from "./ConvexClientProvider";
import { ClerkNav } from "./ClerkNav";
import { SignedInRoleSync } from "./SignedInRoleSync";

const hasClerkPublishableKey = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

export function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // These pages use local data and work without auth or backend connectivity.
  if (pathname === "/demo/wisselmodule" || pathname === wedstrijdzakenPilotPath) return <>{children}</>;

  const content = (
    <ConvexClientProvider>
      {hasClerkPublishableKey ? (
        <>
          <SignedInRoleSync />
          <ClerkNav />
        </>
      ) : null}
      {children}
    </ConvexClientProvider>
  );

  if (!hasClerkPublishableKey) {
    return content;
  }

  return <ClerkProvider>{content}</ClerkProvider>;
}
