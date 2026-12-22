import test from "node:test";
import assert from "node:assert/strict";
import {
  legacyComponentKey,
  resolveCanonicalComponent,
  validateClassMappings,
  type WrynchVkngClassMapping
} from "./adapters/vkng/component-map.js";

const mappings: WrynchVkngClassMapping[] = [
  {
    wrynchOntologyVersion: "1.3.0",
    wrynchClassId: 4,
    wrynchClassName: "tire",
    canonicalComponentId: "vkng:component/tire"
  }
];

test("legacy component keys retain position separately from canonical class identity", () => {
  assert.equal(legacyComponentKey(4, "left_front"), "4@left_front");
  assert.deepEqual(resolveCanonicalComponent("4@left_front", mappings, "1.3.0"), {
    canonicalComponentId: "vkng:component/tire",
    position: "left_front",
    legacyCompKey: "4@left_front",
    wrynchClassId: 4,
    wrynchOntologyVersion: "1.3.0"
  });
});

test("unmapped classes and ontology versions remain unresolved", () => {
  assert.equal(resolveCanonicalComponent("5@right_front", mappings, "1.3.0"), null);
  assert.equal(resolveCanonicalComponent("4@left_front", mappings, "1.2.0"), null);
});

test("component keys reject malformed identifiers", () => {
  assert.throws(() => resolveCanonicalComponent("bad-key", mappings, "1.3.0"));
  assert.throws(() => legacyComponentKey(-1, null));
});

test("mapping validation permits the same class id in separate ontology versions", () => {
  assert.deepEqual(validateClassMappings([
    ...mappings,
    { ...mappings[0], wrynchOntologyVersion: "1.2.0", canonicalComponentId: "vkng:component/tire" }
  ]), []);
});

test("mapping validation rejects duplicate source keys and missing canonical identifiers", () => {
  const issues = validateClassMappings([
    ...mappings,
    { ...mappings[0] },
    { ...mappings[0], wrynchClassId: 8, canonicalComponentId: "" }
  ]);
  assert.ok(issues.some(issue => issue.includes("Duplicate ontology mapping key")));
  assert.ok(issues.some(issue => issue.includes("missing its canonical VKNG identifier")));
});
