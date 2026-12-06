export function matchPeriodWord(periodCount: number): "helft" | "kwart" {
  return periodCount === 2 ? "helft" : "kwart";
}

export function formatMatchPeriod(periodNumber: number, periodCount: number): string {
  if (periodCount !== 2) return `Kwart ${periodNumber}`;

  const halves = ["Eerste helft", "Tweede helft"];
  return halves[periodNumber - 1] ?? `Helft ${periodNumber}`;
}
