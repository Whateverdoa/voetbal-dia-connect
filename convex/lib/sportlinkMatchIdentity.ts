type SportlinkMatchIdentifiers = {
  sportlinkWedstrijdcode?: string;
  sportlinkWedstrijdnummer?: string;
};

export function normalizeSportlinkIdentifier(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const identifier = String(value).trim();
  const number = Number(identifier);
  if (!/^\d+$/.test(identifier) || !Number.isSafeInteger(number) || number <= 0) {
    return undefined;
  }
  return identifier;
}

/** Never derive bond identifiers from a DIA share code or a VoetbalAssist ID. */
export function getSportlinkMatchIdentifiers(
  match: SportlinkMatchIdentifiers,
): SportlinkMatchIdentifiers {
  const sportlinkWedstrijdcode = normalizeSportlinkIdentifier(match.sportlinkWedstrijdcode);
  return {
    sportlinkWedstrijdcode,
    sportlinkWedstrijdnummer: sportlinkWedstrijdcode
      ? normalizeSportlinkIdentifier(match.sportlinkWedstrijdnummer)
      : undefined,
  };
}
