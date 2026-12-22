/**
 * Wrynch adapter contract.
 *
 * This module defines the boundary between Wrynch's shop/inspection workflows
 * and VKNG's application-independent vehicle intelligence. Persistence and
 * authentication remain the responsibility of the host application.
 */
export const WRYNCH_ADAPTER_CONTRACT_VERSION = "1.0.0" as const;

export type WrynchReviewStatus = "pending" | "confirmed" | "rejected";
export type WrynchReasoningStatus = "supported" | "insufficient_evidence" | "conflicted";

export interface WrynchVehicleReference {
  /** Stable ID owned by the Wrynch application. */
  wrynchVehicleId: string;
  vin?: string;
}

export interface WrynchCanonicalVehicle {
  wrynchVehicleId: string;
  canonicalVehicleId: string | null;
  /** Unknown must remain null; callers must not infer compatibility from absence. */
  resolution: "resolved" | "insufficient_evidence" | "conflicted";
}

export interface WrynchComponentReference {
  canonicalComponentId: string;
  /** Example: left_front. Keep shop template/inspection point IDs separate. */
  position?: string;
}

export interface WrynchEvidenceReference {
  id: string;
  kind: "photo" | "measurement" | "technician_note" | "diagnostic_code" | "service_record";
  recordedAt: string;
  recordedBy: string;
  source: string;
  /** Reference only: binary media remains in the host app's storage. */
  uri?: string;
}

export interface WrynchComponentObservation {
  id: string;
  tenantId: string;
  wrynchVehicleId: string;
  component: WrynchComponentReference;
  evidence: WrynchEvidenceReference[];
  reviewStatus: WrynchReviewStatus;
  observedAt: string;
  /** Optional mapping from a shop-specific inspection point to canonical parts. */
  inspectionPointId?: string;
}

export interface WrynchReasoningResult {
  status: WrynchReasoningStatus;
  explanation: string;
  supportingEvidenceIds: string[];
  missingEvidence: string[];
}

export interface WrynchIntelligenceAdapter {
  resolveVehicle(vehicle: WrynchVehicleReference): Promise<WrynchCanonicalVehicle>;
  recordObservation(observation: WrynchComponentObservation): Promise<{ observationId: string }>;
  getComponentHistory(
    tenantId: string,
    wrynchVehicleId: string,
    canonicalComponentId: string
  ): Promise<WrynchComponentObservation[]>;
  evaluate(
    tenantId: string,
    wrynchVehicleId: string,
    canonicalComponentId: string
  ): Promise<WrynchReasoningResult>;
}

/** Reject malformed observations before handing them to a persistence adapter. */
export function validateWrynchObservation(
  observation: WrynchComponentObservation
): string[] {
  const issues: string[] = [];
  if (!observation.id.trim()) issues.push("Observation id is required.");
  if (!observation.tenantId.trim()) issues.push("Tenant id is required.");
  if (!observation.wrynchVehicleId.trim()) issues.push("Wrynch vehicle id is required.");
  if (!observation.component.canonicalComponentId.trim()) {
    issues.push("Canonical component id is required.");
  }
  if (!Number.isFinite(Date.parse(observation.observedAt))) {
    issues.push("observedAt must be a valid ISO date/time.");
  }
  for (const evidence of observation.evidence) {
    if (!evidence.id.trim()) issues.push("Evidence id is required.");
    if (!evidence.recordedBy.trim()) issues.push("Evidence author is required.");
    if (!evidence.source.trim()) issues.push("Evidence source is required.");
    if (!Number.isFinite(Date.parse(evidence.recordedAt))) {
      issues.push("Evidence recordedAt must be a valid ISO date/time.");
    }
  }
  return issues;
}

/**
 * Only technician-confirmed observations may contribute to confirmed history
 * or customer-facing output. Pending and rejected observations are preserved
 * for audit/review but filtered from confirmed state.
 */
export function confirmedWrynchObservations(
  observations: WrynchComponentObservation[],
  tenantId: string,
  wrynchVehicleId: string,
  canonicalComponentId?: string
): WrynchComponentObservation[] {
  return observations.filter((item) =>
    item.tenantId === tenantId &&
    item.wrynchVehicleId === wrynchVehicleId &&
    item.reviewStatus === "confirmed" &&
    (!canonicalComponentId || item.component.canonicalComponentId === canonicalComponentId)
  );
}

/** A conservative default: no usable evidence means insufficient evidence, never support. */
export function classifyWrynchEvidence(
  supportingEvidenceIds: string[],
  hasConflict = false
): WrynchReasoningStatus {
  if (hasConflict) return "conflicted";
  return supportingEvidenceIds.length > 0 ? "supported" : "insufficient_evidence";
}
