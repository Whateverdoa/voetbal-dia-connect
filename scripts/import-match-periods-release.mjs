import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import ts from "typescript";
import { ConvexClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { assertReleaseSource } from "./match-plan-audit-release.mjs";

const target = "https://nautical-condor-5.convex.cloud";
const repairModulePath = "import/repairImportedMatchPeriods.js";
const helpersName = "diaPublishedImportPeriodHelpers";

// Fingerprints of the reviewed production sources. These modules differ from
// main, so patch only their insertions and retain their current implementations.
const importers = {
  "import/syncWedstrijdenToMatches.js": {
    sha256: "f3684204726d7bfd3d19dadcec1eb0657f3b4f7cd74d0c350018db691fe360ad",
    team: "team",
    more: ", competition: wedstrijd.categorie, matchType: wedstrijd.type",
  },
  "import/sportlinkUpsert.js": {
    sha256: "6fd1d5a0835f913f3ee6416d489da40e056e83f44418af0f3a7ad62c43813761",
    team: "team",
    more: "",
  },
  "import/importMatches.js": {
    sha256: "4f96adab5dbe72793cb4762ed498dc724825aaee895acb05058b2d4b91cc2a1c",
    team: "n",
    more: "",
  },
};

export function updateProductionImporter(source, helperBundle, team, more = "") {
  assert(!source.includes(helpersName), "Importer already patched");
  const tree = ts.createSourceFile("importer.js", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const inserts = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "insert" && node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === "matches") {
      inserts.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  assert.equal(inserts.length, 1, "Expected one match insert");
  const insert = inserts[0];
  const fields = insert.arguments[1];
  assert(fields && ts.isObjectLiteralExpression(fields));
  const property = (name) => fields.properties.find(
    (field) => ts.isPropertyAssignment(field) && field.name.getText(tree) === name,
  )?.initializer;
  const teamId = property("teamId");
  assert.equal(teamId?.getText(tree), `${team}._id`);
  const count = property("quarterCount");
  const current = property("currentQuarter");
  assert.equal(count?.getText(tree), "4");
  assert(current && ts.isConditionalExpression(current));
  assert.equal(current.whenTrue.getText(tree), "4");
  assert.equal(current.whenFalse.getText(tree), "1");

  let statement = insert;
  while (statement.parent && !ts.isStatement(statement)) statement = statement.parent;
  assert(statement.parent && ts.isBlock(statement.parent), "Unexpected match insertion scope");
  const timing = `const diaImportedQuarterCount = ${helpersName}.resolveImportedMatchPeriods({teamSlug: ${team}.slug, teamName: ${team}.name${more}}) ?? 4;\n`;
  assert(!source.includes("diaImportedQuarterCount"));
  const changes = [
    [statement.getStart(tree), statement.getStart(tree), timing],
    [current.whenTrue.getStart(tree), current.whenTrue.end, "diaImportedQuarterCount"],
    [count.getStart(tree), count.end, "diaImportedQuarterCount"],
  ];
  let patched = source;
  for (const [start, end, value] of changes.sort(([a], [b]) => b - a)) {
    patched = patched.slice(0, start) + value + patched.slice(end);
  }
  return `${helperBundle}\n${patched}`;
}

async function bundle(entry, options = {}) {
  return await build({
    entryPoints: [entry], bundle: true, write: false, format: "esm",
    platform: "browser", target: "esnext", metafile: true, ...options,
  });
}

async function composeRelease(original) {
  const helpers = await bundle("convex/import/importedMatchPeriods.ts", { format: "iife", globalName: helpersName });
  const repair = await bundle("convex/import/repairImportedMatchPeriods.ts");
  const exports = Object.values(repair.metafile.outputs)[0].exports.sort();
  assert.deepEqual(exports, ["apply", "preview"], "Unexpected repair exports");
  for (const path of Object.keys(importers)) {
    assert(original.modules.some((module) => module.path === path), `Missing production module ${path}`);
  }
  assert(!original.modules.some((module) => module.path === repairModulePath), "Repair module already deployed");
  const modules = original.modules.map((module) => {
    const config = importers[module.path];
    if (!config) return module;
    assert.equal(module.environment, "isolate");
    assert.equal(createHash("sha256").update(module.source).digest("hex"), config.sha256, `Production importer changed: ${module.path}`);
    return {
      ...module,
      source: updateProductionImporter(module.source, helpers.outputFiles[0].text, config.team, config.more),
      sourceMap: null,
    };
  });
  modules.push({ path: repairModulePath, source: repair.outputFiles[0].text, sourceMap: null, environment: "isolate" });
  return modules;
}

export async function releaseImportMatchPeriods({ adminKey, deploymentUrl, checkOnly = true }) {
  assert.equal(deploymentUrl, target, "Unexpected deployment target");
  assert(adminKey, "Production deployment authentication required");
  const post = async (endpoint, body = {}) => {
    const response = await fetch(target + endpoint, {
      method: "POST",
      headers: { Authorization: `Convex ${adminKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, adminKey }),
      signal: AbortSignal.timeout(90_000),
    });
    assert(response.ok, `Production release request failed (${endpoint}, ${response.status})`);
    return await response.json();
  };
  const client = new ConvexClient(target, { unsavedChangesWarning: false });
  client.setAdminAuth(adminKey);
  const readSchemas = () => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Schema inspection timed out")), 20_000);
    const unsubscribe = client.onUpdate(makeFunctionReference("_system/frontend/getSchemas"), {}, (value) => {
      clearTimeout(timeout);
      unsubscribe();
      resolve(value);
    }, (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });

  try {
    const original = await post("/api/get_config");
    const hashes = await post("/api/get_config_hashes");
    assert.equal(hashes.nodeVersion ?? null, null, "Unexpected production Node runtime");
    assert.equal(hashes.nodeDependencies?.length ?? 0, 0, "Unexpected production Node dependencies");
    const schemas = await readSchemas();
    assert(schemas.active && !schemas.inProgress, "Another schema preparation is in progress");
    const schema = original.modules.find((module) => module.path === "schema.js");
    assert(schema, "Active schema module missing");
    const modules = await composeRelease(original);
    const candidate = { ...original, modules };
    for (const module of original.modules) {
      if (!importers[module.path]) assert.deepEqual(modules.find((entry) => entry.path === module.path), module);
    }
    if (checkOnly) {
      console.log("Preflight passed for three importers and the repair module. The active schema and other modules are retained.");
      return;
    }

    assertReleaseSource(await post("/api/get_config"), original);
    const prepared = await post("/api/prepare_schema", { bundle: schema, dryRun: false });
    assert(prepared.schemaId && (prepared.disabled?.length ?? 0) === 0, "Existing schema/index preservation failed");
    assertReleaseSource(await post("/api/get_config"), original);
    await post("/api/push_config", {
      config: original.config, modules, udfServerVersion: original.udfServerVersion,
      schemaId: prepared.schemaId, nodeDependencies: [], nodeVersion: null,
    });
    assertReleaseSource(await post("/api/get_config"), candidate);
    const after = await readSchemas();
    assert.deepEqual(JSON.parse(after.active), JSON.parse(schemas.active));
    console.log("Three importers and the repair module deployed. The active schema and other modules are retained.");
  } finally {
    await client.close();
  }
}
