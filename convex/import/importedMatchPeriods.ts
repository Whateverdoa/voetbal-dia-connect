import { normalizeDiaSlug } from "./diaTeamNormalize";

type ImportedMatchFormat = {
  teamSlug: string;
  teamName?: string;
  competition?: string;
  matchType?: string;
};

function normalizedTeamLabel(label: string): string {
  return normalizeDiaSlug(label.trim().replace(/^DIA\s+/i, ""));
}

export function resolveImportedMatchPeriods({
  teamSlug,
  teamName,
  competition,
  matchType,
}: ImportedMatchFormat): 2 | 4 | undefined {
  const labels = [competition, matchType, teamSlug, teamName].join(" ");
  const explicitSizes = new Set(
    Array.from(
      labels.matchAll(/\b(6|7|8|9|11)\s*(?:(?:tegen|[x×]|v(?:s\.?)?)\s*\1|-?\s*tal)\b/gi),
      ([, size]) => size,
    ),
  );
  if (explicitSizes.size > 0) {
    if (explicitSizes.size !== 1) return undefined;
    if (explicitSizes.has("8")) return 4;
    if (explicitSizes.has("11")) return 2;
    return undefined;
  }

  const slug = normalizedTeamLabel(teamSlug);
  const team = /^(?:(?:jo|mo)\d{1,2}-\d+|(?:zo|za|vr)[1-9]\d?)$/.test(slug)
    ? slug
    : normalizedTeamLabel(teamName ?? "");
  if (/^(?:jo1[12]|mo11)-\d+$/.test(team)) return 4;
  if (/^(?:zo|za|vr)[1-9]\d?$/.test(team)) return 2;
  if (/^mo(?:13|15|17|20)-\d+$/.test(team)) {
    // From the second class down, girls' teams can switch between 11 and 9.
    const regularLeague = !/\b(?:beker|cup|pilot|vriendschappelijk|oefenwedstrijd)\w*/i.test(labels);
    const knownEleven = /\b(?:cat(?:egorie)?\.?\s*a|hoofdklasse|(?:1e|eerste)\s+(?:divisie|klasse))\b/i.test(competition ?? "");
    return regularLeague && knownEleven ? 2 : undefined;
  }
  if (!/^jo(?:1[3-9]|2[0-3])-\d+$/.test(team)) return undefined;

  // The regional O13 league is 11-a-side. Cup rounds and pilot formats can differ.
  if (team.startsWith("jo13-") && /\b(?:beker|cup|pilot|vriendschappelijk|oefenwedstrijd|noord)\w*/i.test(labels)) {
    return undefined;
  }

  return 2;
}
