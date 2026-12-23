import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const source = JSON.parse(readFileSync(resolve(root, "src/data/ontology.json"), "utf8"));
const seed = JSON.parse(readFileSync(resolve(root, "src/vkng/ontology/wrynch-component-seed.v1.3.json"), "utf8"));
const errors = [];

if (seed.status !== "candidate_not_authoritative") errors.push("Seed must remain explicitly non-authoritative.");
if (seed.source?.ontologyVersion !== source.version) errors.push("Wrynch ontology version does not match the seed source version.");
if (seed.classes.length !== source.classes.length) errors.push("Seed class count does not match the Wrynch ontology.");

const byId = new Map(seed.classes.map(item => [item.wrynchClassId, item]));
const names = new Set();
const canonicalIds = new Set();

for (const item of source.classes) {
  const mapped = byId.get(item.id);
  if (!mapped) {
    errors.push(`Missing Wrynch class id ${item.id} (${item.name}).`);
    continue;
  }
  if (mapped.wrynchClassName !== item.name) errors.push(`Class name mismatch for Wrynch id ${item.id}.`);
  if (mapped.label !== item.label) errors.push(`Label mismatch for Wrynch id ${item.id}.`);
  if (mapped.category !== item.category) errors.push(`Category mismatch for Wrynch id ${item.id}.`);
  if (JSON.stringify(mapped.positions) !== JSON.stringify(item.positions)) errors.push(`Position mismatch for Wrynch id ${item.id}.`);
  if (mapped.positionRule !== item.positionRule) errors.push(`Position rule mismatch for Wrynch id ${item.id}.`);
  if (mapped.proposedVkngNodeType !== (item.category === "fluids" ? "fluid" : "component")) {
    errors.push(`Proposed node type mismatch for Wrynch id ${item.id}.`);
  }
  if (!mapped.proposedCanonicalId.startsWith("https://vkng.wrynch.dev/ontology#component/")) {
    errors.push(`Invalid proposed canonical ID for Wrynch id ${item.id}.`);
  }
  if (names.has(item.name)) errors.push(`Duplicate Wrynch class name: ${item.name}.`);
  names.add(item.name);
  if (canonicalIds.has(mapped.proposedCanonicalId)) errors.push(`Duplicate canonical ID: ${mapped.proposedCanonicalId}.`);
  canonicalIds.add(mapped.proposedCanonicalId);
}

if (errors.length) {
  for (const error of errors) process.stderr.write(`ERROR: ${error}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Validated ${seed.classes.length} candidate component mappings against Wrynch ontology ${source.version}.\n`);
  process.stdout.write("These mappings remain candidates and are not enabled for production writes.\n");
}
