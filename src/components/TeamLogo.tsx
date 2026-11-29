"use client";

import { useState } from "react";
import { findLocalLogo, getLogoInitials } from "@/lib/logos";

const sizes = {
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-16 w-16 text-base",
} as const;

interface TeamLogoProps {
  logoUrl: string | null | undefined;
  teamName: string;
  size?: keyof typeof sizes;
  className?: string;
}

export function TeamLogo({
  logoUrl,
  teamName,
  size = "md",
  className = "",
}: TeamLogoProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const sizeClass = sizes[size];
  const localLogo = findLocalLogo(teamName);
  const suppliedLogo = logoUrl && !/\/GeenClubLogo\.png(?:[?#]|$)/i.test(logoUrl)
    ? logoUrl
    : null;
  // Sportlink document URLs are signed and can expire between imports.
  const candidates = suppliedLogo?.startsWith("https://binaries.sportlink.com/")
    ? [localLogo, suppliedLogo]
    : [suppliedLogo, localLogo];
  const src = candidates.find((url) => url && !failedUrls.includes(url));

  if (!src) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-slate-200 font-semibold text-slate-500 ${sizeClass} ${className}`}
        aria-label={`Logo ${teamName}`}
      >
        {getLogoInitials(teamName)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={`Logo ${teamName}`}
      onError={() => setFailedUrls((urls) => [...urls, src])}
      className={`rounded-md object-contain ${sizeClass} ${className}`}
      referrerPolicy="no-referrer"
    />
  );
}
