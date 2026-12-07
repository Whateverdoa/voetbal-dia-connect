import assert from "node:assert/strict";
import test from "node:test";
import { updateProductionImporter } from "./import-match-periods-release.mjs";

const helpers = `const diaPublishedImportPeriodHelpers = {
  resolveImportedMatchPeriods: ({ competition, teamSlug }) => competition === "8v8" || teamSlug === "jo12-2" ? 4 : 2
};`;
const source = `
async function importer(db, team, wedstrijd, finished, existing) {
  if (existing) return await db.patch(existing, { status: "scheduled" });
  const id = await db.insert("matches", {
    teamId: team._id,
    currentQuarter: finished ? 4 : 1,
    quarterCount: 4,
    venueField: "Testveld",
  });
  return id;
}
`;

test("patches the new match period defaults without changing existing match updates", async () => {
  const patched = updateProductionImporter(source, helpers, "team", ", competition: wedstrijd.categorie");
  const importer = new Function(`${patched}\nreturn importer;`)();
  const db = { insert: async (_table, match) => match, patch: async (id, patch) => ({ id, patch }) };
  const team = { _id: "test", slug: "jo13-2", name: "JO13-2" };
  const fixture = { categorie: "competitie" };
  assert.deepEqual(await importer(db, team, fixture, true), {
    teamId: "test", currentQuarter: 2, quarterCount: 2, venueField: "Testveld",
  });
  assert.equal((await importer(db, team, fixture, false)).currentQuarter, 1);
  assert.equal((await importer(db, team, { categorie: "8v8" }, true)).currentQuarter, 4);
  assert.deepEqual(await importer(db, team, fixture, true, "existing"), {
    id: "existing", patch: { status: "scheduled" },
  });
});

test("rejects unexpected insertions and repeated patches", () => {
  assert.throws(() => updateProductionImporter(source.repeat(2), helpers, "team"), /one match insert/);
  assert.throws(() => updateProductionImporter(source, helpers, "otherTeam"));
  assert.throws(() => updateProductionImporter(source.replace("quarterCount: 4", "quarterCount: 2"), helpers, "team"));
  const patched = updateProductionImporter(source, helpers, "team");
  assert.throws(() => updateProductionImporter(patched, helpers, "team"), /already patched/);
});
