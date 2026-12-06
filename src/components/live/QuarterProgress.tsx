"use client";

import clsx from "clsx";
import { formatMatchPeriod } from "@/lib/matchPeriodLabels";

interface QuarterProgressProps {
  currentQuarter: number;
  quarterCount: number; // 2 for halves, 4 for quarters
  status: string;
  className?: string;
}

export function QuarterProgress({
  currentQuarter,
  quarterCount,
  status,
  className,
}: QuarterProgressProps) {
  const isFinished = status === "finished";
  const isLive = status === "live";
  const isHalftime = status === "halftime";
  const isScheduled = status === "scheduled" || status === "lineup";

  const isHalfFormat = quarterCount === 2;
  const labels = Array.from({ length: isHalfFormat ? 2 : 4 }, (_, index) =>
    formatMatchPeriod(index + 1, quarterCount)
  );

  return (
    <div className={clsx("flex items-center justify-center gap-2", className)}>
      {labels.map((label, index) => {
        const quarterNumber = index + 1;
        const isPast = quarterNumber < currentQuarter || isFinished;
        const isCurrent = quarterNumber === currentQuarter && !isFinished;
        const isFuture = quarterNumber > currentQuarter && !isFinished;

        // Show rest indicator between the previous completed quarter and the next one
        // currentQuarter has already advanced, so rest is between (currentQuarter - 1) and currentQuarter
        const showHalftimeIndicator =
          isHalftime && currentQuarter > 1 && quarterNumber === currentQuarter - 1;

        return (
          <div key={label} className="flex items-center gap-2">
            <div
              aria-current={isCurrent ? "step" : undefined}
              className={clsx(
                "flex h-10 items-center justify-center whitespace-nowrap rounded-full font-bold transition-all",
                isHalfFormat ? "px-3 text-sm" : "w-12 text-[11px]",
                isPast && "bg-white/30 text-white",
                isCurrent && isLive && "bg-white text-dia-black ring-2 ring-white ring-offset-2 ring-offset-dia-black",
                isCurrent && isHalftime && "bg-white text-orange-600 ring-2 ring-white ring-offset-2 ring-offset-orange-500",
                isCurrent && !isLive && !isHalftime && "bg-white/50 text-white",
                isFuture && "bg-white/10 text-white/50",
                isScheduled && "bg-white/10 text-white/50"
              )}
            >
              {label}
            </div>
            {/* Connector line between match periods */}
            {index < labels.length - 1 && (
              <div
                className={clsx(
                  "w-2 sm:w-4 h-0.5",
                  isPast ? "bg-white/50" : "bg-white/20"
                )}
              />
            )}
            {/* Halftime indicator */}
            {showHalftimeIndicator && (
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-white/70">
                RUST
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
