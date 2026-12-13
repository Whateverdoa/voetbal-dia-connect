export const availabilityTimeZone = "Europe/Amsterdam";

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: availabilityTimeZone,
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dayFormatter = new Intl.DateTimeFormat("nl-NL", {
  timeZone: availabilityTimeZone,
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function availabilityDateKey(timestamp: number): string {
  const parts = dateKeyFormatter.formatToParts(timestamp);
  const part = (type: "year" | "month" | "day") => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

export function formatAvailabilityDate(date: string): string {
  return dayFormatter.format(new Date(`${date}T12:00:00Z`));
}
