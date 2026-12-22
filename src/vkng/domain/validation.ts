import { NODE_TYPES, PREDICATES, type Assertion, type FitmentRule, type VehicleState } from "./vkng.js";

export interface ValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  path?: string;
}

export function validateAssertion(assertion: Assertion): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!PREDICATES.includes(assertion.predicate)) {
    issues.push({ severity: "error", code: "UNKNOWN_PREDICATE", message: `Unknown predicate: ${assertion.predicate}`, path: "predicate" });
  }
  if (assertion.confidence != null && (!Number.isFinite(assertion.confidence) || assertion.confidence < 0 || assertion.confidence > 1)) {
    issues.push({ severity: "error", code: "INVALID_CONFIDENCE", message: "Confidence must be between 0 and 1.", path: "confidence" });
  }
  if (assertion.validFrom && assertion.validTo && new Date(assertion.validTo) < new Date(assertion.validFrom)) {
    issues.push({ severity: "error", code: "INVALID_INTERVAL", message: "validTo cannot precede validFrom.", path: "validTo" });
  }
  return issues;
}

export function validateVehicleState(state: VehicleState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!state.vehicleId.trim()) {
    issues.push({ severity: "error", code: "MISSING_VEHICLE_ID", message: "vehicleId is required.", path: "vehicleId" });
  }
  for (const [index, assertion] of (state.assertions ?? []).entries()) {
    issues.push(...validateAssertion(assertion).map(issue => ({ ...issue, path: `assertions[${index}].${issue.path ?? ""}` })));
  }
  return issues;
}

export function validateFitmentRule(rule: FitmentRule): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!["direct","conditional","modification_required","incompatible","unknown"].includes(rule.status)) {
    issues.push({ severity: "error", code: "UNKNOWN_FITMENT_STATUS", message: `Unknown fitment status: ${rule.status}`, path: "status" });
  }
  if (rule.status === "conditional" && !(rule.requirements?.length)) {
    issues.push({ severity: "warning", code: "CONDITIONAL_WITHOUT_REQUIREMENTS", message: "Conditional fitment should declare requirements.", path: "requirements" });
  }
  if (rule.status === "modification_required" && !(rule.effects?.length || rule.requirements?.length)) {
    issues.push({ severity: "warning", code: "MODIFICATION_WITHOUT_DETAIL", message: "Modification-required fitment should describe the required change.", path: "requirements" });
  }
  return issues;
}

export function validateVocabulary(nodeType: string): ValidationIssue[] {
  return NODE_TYPES.includes(nodeType as typeof NODE_TYPES[number])
    ? []
    : [{ severity: "error", code: "UNKNOWN_NODE_TYPE", message: `Unknown node type: ${nodeType}`, path: "type" }];
}
