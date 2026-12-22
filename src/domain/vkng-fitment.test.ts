import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePartFitment } from "../vkng/domain/fitment-engine.js";
import type { EvidenceRecord } from "../vkng/domain/provenance.js";
import type { VehicleState } from "../vkng/domain/vkng.js";

const state: VehicleState = {
  vehicleId: "vkng-vehicle-1",
  factory: { engine: "5.3L", trim: "LT" },
  current: { engine: "5.3L", trim: "LT" },
  installedParts: [],
  modifications: []
};
const manufacturerEvidence: EvidenceRecord[] = [{
  id: "e-oem", sourceId: "OEM", type: "manufacturer", capturedAt: "2026-01-01T00:00:00Z"
}];

test("configuration-specific direct fitment resolves only when its condition matches", () => {
  const result = evaluatePartFitment(state, "part-1", [{
    id: "rule-direct", partId: "part-1", status: "direct", confidence: 0.98,
    when: { kind: "attribute", path: "current.engine", operator: "eq", value: "5.3L" }
  }]);
  assert.equal(result.status, "direct");
});

test("a mismatched vehicle configuration remains unknown", () => {
  const result = evaluatePartFitment(state, "part-1", [{
    id: "rule-wrong", partId: "part-1", status: "direct", confidence: 0.98,
    when: { kind: "attribute", path: "current.engine", operator: "eq", value: "6.2L" }
  }]);
  assert.equal(result.status, "unknown");
  assert.equal(result.confidence, null);
});

test("a supported incompatibility takes precedence over a direct fitment rule", () => {
  const result = evaluatePartFitment(state, "part-1", [
    { id: "rule-direct", partId: "part-1", status: "direct", confidence: 0.98 },
    {
      id: "rule-incompatible", partId: "part-1", status: "incompatible", confidence: 0.95,
      evidenceIds: ["e-oem"],
      when: { kind: "attribute", path: "current.trim", operator: "eq", value: "LT" }
    }
  ], manufacturerEvidence);
  assert.equal(result.status, "incompatible");
});

test("unsupported high-impact fitment is downgraded to unknown", () => {
  const result = evaluatePartFitment(state, "part-1", [{
    id: "rule-incompatible", partId: "part-1", status: "incompatible", confidence: 0.99,
    evidenceIds: ["e-user"]
  }], [{
    id: "e-user", sourceId: "user", type: "user_report", capturedAt: "2026-01-01T00:00:00Z"
  }]);
  assert.equal(result.status, "unknown");
  assert.equal(result.confidence, null);
});

test("evidence quality caps the confidence of a fitment conclusion", () => {
  const result = evaluatePartFitment(state, "part-1", [{
    id: "rule-direct", partId: "part-1", status: "direct", confidence: 0.99,
    evidenceIds: ["e-aftermarket"]
  }], [{
    id: "e-aftermarket", sourceId: "catalog", type: "aftermarket_catalog", capturedAt: "2026-01-01T00:00:00Z"
  }]);
  assert.equal(result.status, "direct");
  assert.equal(result.confidence, 0.85);
});
