import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyWrynchEvidence,
  confirmedWrynchObservations,
  validateWrynchObservation,
  type WrynchComponentObservation
} from "../vkng/adapters/wrynch.js";

const observation = (overrides: Partial<WrynchComponentObservation> = {}): WrynchComponentObservation => ({
  id: "obs-1",
  tenantId: "shop-1",
  wrynchVehicleId: "vehicle-1",
  component: { canonicalComponentId: "vkng:component/tire", position: "left_front" },
  evidence: [{
    id: "photo-1", kind: "photo", recordedAt: "2026-12-22T12:00:00Z",
    recordedBy: "tech-1", source: "wrynch-camera"
  }],
  reviewStatus: "confirmed",
  observedAt: "2026-12-22T12:00:00Z",
  ...overrides
});

test("confirmed history excludes pending and rejected observations", () => {
  const rows = [
    observation(),
    observation({ id: "obs-pending", reviewStatus: "pending" }),
    observation({ id: "obs-rejected", reviewStatus: "rejected" })
  ];
  assert.deepEqual(
    confirmedWrynchObservations(rows, "shop-1", "vehicle-1").map(item => item.id),
    ["obs-1"]
  );
});

test("confirmed history is isolated by tenant and vehicle", () => {
  const rows = [
    observation(),
    observation({ id: "other-shop", tenantId: "shop-2" }),
    observation({ id: "other-vehicle", wrynchVehicleId: "vehicle-2" })
  ];
  assert.deepEqual(
    confirmedWrynchObservations(rows, "shop-1", "vehicle-1").map(item => item.id),
    ["obs-1"]
  );
});

test("component history can be filtered to a canonical component", () => {
  const rows = [
    observation(),
    observation({ id: "wheel", component: { canonicalComponentId: "vkng:component/wheel", position: "left_front" } })
  ];
  assert.deepEqual(
    confirmedWrynchObservations(rows, "shop-1", "vehicle-1", "vkng:component/tire").map(item => item.id),
    ["obs-1"]
  );
});

test("malformed observations are rejected before persistence", () => {
  const invalid = observation({
    tenantId: " ",
    observedAt: "not-a-date",
    evidence: [{ id: " ", kind: "photo", recordedAt: "bad", recordedBy: " ", source: " " }]
  });
  const issues = validateWrynchObservation(invalid);
  assert.ok(issues.some(issue => issue.includes("Tenant id is required")));
  assert.ok(issues.some(issue => issue.includes("observedAt")));
  assert.ok(issues.some(issue => issue.includes("Evidence id is required")));
});

test("reasoning remains insufficient without evidence and preserves conflict", () => {
  assert.equal(classifyWrynchEvidence([]), "insufficient_evidence");
  assert.equal(classifyWrynchEvidence(["evidence-1"], true), "conflicted");
  assert.equal(classifyWrynchEvidence(["evidence-1"]), "supported");
});
