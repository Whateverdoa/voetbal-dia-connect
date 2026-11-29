/**
 * Logo resolution helpers for teams and clubs.
 *
 * Resolve order: team logo → club logo → null.
 */

export function resolveLogoUrl(
  teamLogoUrl?: string | null,
  clubLogoUrl?: string | null,
): string | null {
  return teamLogoUrl || clubLogoUrl || null;
}

/**
 * Extract up to two uppercase initials from a team/club name.
 * "JO12-1" → "JO", "DIA" → "DI", "Fc Utrecht" → "FU"
 */
export function getLogoInitials(name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, "");
  if (letters.length === 0) return "??";
  return letters.slice(0, 2).toUpperCase();
}

/**
 * Club artwork served locally. Additional 2026/27 opponents were verified
 * against the logos in the public RKVV DIA match programme.
 */
export const LOCAL_LOGOS: Record<string, string> = {
  "st altena/almkerk": "/logos/st-altena-almkerk.png",
  "sc 't zand": "/logos/sc-t-zand.png",
  "sv capelle": "/logos/sv-capelle.png",
  "sv reeshof": "/logos/sv-reeshof.png",
  "tsv gudok": "/logos/tsv-gudok.png",
  "tvc breda": "/logos/tvc-breda.png",
  "fc right-oh": "/logos/fc-right-oh.png",
  "the gunners": "/logos/the-gunners.png",
  "madese boys": "/logos/madese-boys.png",
  "moerse boys": "/logos/moerse-boys.png",
  "groen wit": "/logos/groen-wit.png",
  "gloria uc": "/logos/gloria-uc.png",
  "beek vooruit": "/logos/beek-vooruit.png",
  "be ready": "/logos/be-ready.png",
  "olympia'60": "/logos/olympia60.png",
  "irene'58": "/logos/irene58.png",
  "victoria'03": "/logos/victoria03.png",
  "uvv'40": "/logos/uvv40.png",
  "ovc'26": "/logos/ovc26.png",
  "neo'25": "/logos/neo25.png",
  baardwijk: "/logos/baardwijk.png",
  baronie: "/logos/baronie.png",
  bavel: "/logos/bavel.png",
  boeimeer: "/logos/boeimeer.png",
  chaam: "/logos/chaam.png",
  desk: "/logos/desk.png",
  dia: "/logos/dia.png",
  dongen: "/logos/dongen.png",
  dse: "/logos/dse.png",
  gdc: "/logos/gdc.png",
  gilze: "/logos/gilze.png",
  hoeven: "/logos/hoeven.png",
  jeka: "/logos/jeka.png",
  oni: "/logos/oni.png",
  oosterhout: "/logos/oosterhout.png",
  rfc: "/logos/rfc.png",
  rijen: "/logos/rijen.png",
  sarto: "/logos/sarto.png",
  sco: "/logos/sco.png",
  seolto: "/logos/seolto.png",
  terheijden: "/logos/terheijden.png",
  tsc: "/logos/tsc.png",
  vcw: "/logos/vcw.png",
  voab: "/logos/voab.png",
  vvr: "/logos/vvr.png",
  advendo: "/logos/advendo.png",
  aswh: "/logos/aswh.png",
  berkdijk: "/logos/berkdijk.png",
  drechtstreek: "/logos/drechtstreek.png",
  "dussense boys": "/logos/dussense-boys.png",
  "dvo'60": "/logos/dvo60.png",
  "fc moerstraten": "/logos/fc-moerstraten.png",
  "fc tilburg": "/logos/fc-tilburg.png",
  gesta: "/logos/gesta.png",
  gsbw: "/logos/gsbw.png",
  "hz'75": "/logos/hz75.png",
  ifc: "/logos/ifc.png",
  internos: "/logos/internos.png",
  kloetinge: "/logos/kloetinge.png",
  meto: "/logos/meto.png",
  "moc'17": "/logos/moc17.png",
  "neerlandia'31": "/logos/neerlandia31.png",
  pcp: "/logos/pcp.png",
  peursum: "/logos/peursum.png",
  raamsdonk: "/logos/raamsdonk.png",
  rbc: "/logos/rbc.png",
  rkdsv: "/logos/rkdsv.png",
  rsv: "/logos/rsv.png",
  rwb: "/logos/rwb.png",
  sab: "/logos/sab.png",
  "sc emma": "/logos/sc-emma.png",
  "sc gastel": "/logos/sc-gastel.png",
  sps: "/logos/sps.png",
  "st oosterhout/sco": "/logos/oosterhout.png",
  svg: "/logos/svg.png",
  "svo de gaard": "/logos/svo-de-gaard.png",
  "terneuzense boys": "/logos/terneuzense-boys.png",
  unitas: "/logos/unitas.png",
  "unitas'30": "/logos/unitas30.png",
  "v.v. kloetinge": "/logos/kloetinge.png",
  viola: "/logos/viola.png",
  virtus: "/logos/virtus.png",
  "vv bavel": "/logos/bavel.png",
  "vv kloetinge": "/logos/kloetinge.png",
  "vv papendrecht": "/logos/vv-papendrecht.png",
  "vvc'68": "/logos/vvc68.png",
  waspik: "/logos/waspik.png",
  "wds'19": "/logos/wds19.png",
  wieldrecht: "/logos/wieldrecht.png",
  zundert: "/logos/zundert.png",
  zwaluwe: "/logos/zwaluwe.png",
  ameide: "/logos/ameide.png",
  bsc: "/logos/bsc.png",
  cluzona: "/logos/cluzona.png",
  "de alblas": "/logos/de-alblas.png",
  "de markiezaten": "/logos/de-markiezaten.png",
  gjs: "/logos/gjs.png",
  "gsc/ods": "/logos/gsc-ods.png",
  "hvv'24": "/logos/hvv24.png",
  molenschot: "/logos/molenschot.png",
  odio: "/logos/odio.png",
  "oranje wit": "/logos/oranje-wit.png",
  "ovv'67": "/logos/ovv67.png",
  pelikaan: "/logos/pelikaan.png",
  rcd: "/logos/rcd.png",
  rijsoord: "/logos/rijsoord.png",
  "sjo zwaluwe/dhv": "/logos/sjo-zwaluwe-dhv.jpg",
  "st almkerk/altena": "/logos/st-almkerk-altena.png",
  "sv noordeloos": "/logos/sv-noordeloos.png",
  "svo wernhout/zundert": "/logos/svo-wernhout-zundert.png",
  "uno animo": "/logos/uno-animo.png",
  woudrichem: "/logos/woudrichem.png",
  "wvv'67": "/logos/wvv67.png",
};

/** Match the club name at the beginning of a team label. */
export function findLocalLogo(name: string): string | null {
  const normalized = name.toLowerCase().trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  for (const [club, path] of Object.entries(LOCAL_LOGOS)) {
    if (normalized === club || normalized.startsWith(`${club} `)) return path;
  }
  return null;
}
