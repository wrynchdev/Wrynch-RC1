import type { VehicleState } from "./vkng.js";
import type { Condition } from "./conditions.js";
import { evaluateCondition } from "./conditions.js";
import { evidenceQuality } from "./provenance.js";
import type { EvidenceRecord, ProvenanceRecord } from "./provenance.js";

export interface DiagnosticFinding {
  id: string;
  kind: "dtc" | "symptom" | "measurement" | "test" | "observation";
  subjectId: string;
  value?: unknown;
  condition?: Condition;
  evidenceIds?: string[];
  provenance?: ProvenanceRecord[];
}
export interface DiagnosticHypothesis {
  id: string;
  failureModeId: string;
  affectedComponentId?: string;
  requiredFindings?: string[];
  supportingFindingIds?: string[];
  contradictoryFindingIds?: string[];
  when?: Condition;
  confidence: number | null;
  evidenceIds?: string[];
  rationale?: string;
  repairId?: string;
}
export interface DiagnosticStep {
  id: string;
  kind: "inspect" | "measure" | "test" | "compare" | "repair";
  subjectId: string;
  purpose: string;
  requiredBeforeConclusion?: boolean;
}
export interface DiagnosticConclusion {
  caseId: string;
  status: "supported" | "insufficient_evidence" | "conflicted";
  hypothesisId?: string;
  failureModeId?: string;
  affectedComponentId?: string;
  repairId?: string;
  confidence: number | null;
  matchedFindingIds: string[];
  missingFindingIds: string[];
  contradictoryFindingIds: string[];
  evidenceIds: string[];
  provenanceIds: string[];
  rationale: string[];
}
export interface DiagnosticCase {
  id: string;
  vehicleId: string;
  findings: DiagnosticFinding[];
  hypotheses: DiagnosticHypothesis[];
  steps?: DiagnosticStep[];
  evidence?: EvidenceRecord[];
}
interface FindingEvaluation { matched: boolean; rationale: string; }

function findingMatches(state: VehicleState, finding: DiagnosticFinding): FindingEvaluation {
  if (!finding.condition) return { matched: true, rationale: "Observed finding accepted as a case input." };
  const result = evaluateCondition(state, finding.condition);
  return { matched: result.matched, rationale: result.reason };
}
function clamp(value: number): number { return Math.max(0, Math.min(1, value)); }
function unique(values: string[]): string[] { return [...new Set(values)]; }

function findingReliability(finding: DiagnosticFinding, evidence: EvidenceRecord[]): number {
  const records = (finding.evidenceIds ?? [])
    .map(id => evidence.find(item => item.id === id))
    .filter((item): item is EvidenceRecord => Boolean(item));
  if (!records.length) return 0.55;
  return records.reduce((sum, item) => sum + evidenceQuality(item.type, item.confidence).score, 0) / records.length;
}

function hypothesisEvidenceQuality(hypothesis: DiagnosticHypothesis, diagnosticCase: DiagnosticCase): number {
  const records = (hypothesis.evidenceIds ?? [])
    .map(id => diagnosticCase.evidence?.find(item => item.id === id))
    .filter((item): item is EvidenceRecord => Boolean(item));
  if (!records.length) return 0.55;
  return records.reduce((sum, item) => sum + evidenceQuality(item.type, item.confidence).score, 0) / records.length;
}

function scoreHypothesis(
  hypothesis: DiagnosticHypothesis,
  matched: string[],
  supporting: string[],
  contradictory: string[],
  findings: DiagnosticFinding[],
  diagnosticCase: DiagnosticCase
): number {
  const reliability = [...matched, ...supporting]
    .map(id => findings.find(f => f.id === id))
    .filter((f): f is DiagnosticFinding => Boolean(f))
    .map(f => findingReliability(f, diagnosticCase.evidence ?? []));
  const findingScore = reliability.length
    ? reliability.reduce((sum, value) => sum + value, 0) / reliability.length
    : 0;
  const ruleScore = clamp(hypothesis.confidence ?? 0);
  const evidenceScore = hypothesisEvidenceQuality(hypothesis, diagnosticCase);
  const contradictionPenalty = contradictory.length
    ? Math.min(0.75, contradictory.reduce((sum, id) => {
        const finding = findings.find(f => f.id === id);
        return sum + (finding ? findingReliability(finding, diagnosticCase.evidence ?? []) * 0.35 : 0.35);
      }, 0))
    : 0;
  // Explicit hypothesis confidence, evidence quality, and observed finding quality
  // all contribute; contradictions subtract confidence rather than being hidden.
  return clamp((ruleScore * 0.4) + (findingScore * 0.35) + (evidenceScore * 0.25) - contradictionPenalty);
}

export function evaluateDiagnosticCase(state: VehicleState, diagnosticCase: DiagnosticCase): DiagnosticConclusion {
  if (state.vehicleId !== diagnosticCase.vehicleId) {
    return {
      caseId: diagnosticCase.id, status: "insufficient_evidence", confidence: null,
      matchedFindingIds: [], missingFindingIds: [], contradictoryFindingIds: [],
      evidenceIds: [], provenanceIds: [],
      rationale: ["Diagnostic case and vehicle state refer to different vehicles."]
    };
  }

  const findingResults = new Map<string, FindingEvaluation>();
  for (const finding of diagnosticCase.findings) findingResults.set(finding.id, findingMatches(state, finding));

  const candidates = diagnosticCase.hypotheses.map(hypothesis => {
    const required = hypothesis.requiredFindings ?? [];
    const matched = required.filter(id => findingResults.get(id)?.matched === true);
    const missing = required.filter(id => findingResults.get(id)?.matched !== true);
    const supporting = (hypothesis.supportingFindingIds ?? []).filter(id => findingResults.get(id)?.matched === true);
    const contradictory = (hypothesis.contradictoryFindingIds ?? []).filter(id => findingResults.get(id)?.matched === true);
    const conditionMatched = hypothesis.when ? evaluateCondition(state, hypothesis.when).matched : true;
    const applicable = conditionMatched && missing.length === 0;
    const score = applicable ? scoreHypothesis(hypothesis, matched, supporting, contradictory, diagnosticCase.findings, diagnosticCase) : 0;
    return { hypothesis, matched, missing, contradictory, applicable, score };
  });

  const ranked = [...candidates].sort((a,b) =>
    b.score - a.score ||
    (b.hypothesis.confidence ?? -1) - (a.hypothesis.confidence ?? -1) ||
    a.hypothesis.id.localeCompare(b.hypothesis.id)
  );
  const top = ranked[0];

  if (!top || !top.applicable || top.score < 0.6) {
    const evidenceIds = top?.hypothesis.evidenceIds ?? [];
    const provenanceIds = top
      ? diagnosticCase.findings
          .filter(f => evidenceIds.some(e => (f.evidenceIds ?? []).includes(e)))
          .flatMap(f => (f.provenance ?? []).map(p => p.id))
      : [];
    return {
      caseId: diagnosticCase.id,
      status: top?.contradictory.length ? "conflicted" : "insufficient_evidence",
      confidence: top?.score || null,
      matchedFindingIds: top?.matched ?? [],
      missingFindingIds: top?.missing ?? [],
      contradictoryFindingIds: top?.contradictory ?? [],
      evidenceIds: unique(evidenceIds), provenanceIds: unique(provenanceIds),
      rationale: [
        "A DTC, symptom, or measurement alone is not a diagnosis.",
        top?.missing.length ? "Required diagnostic findings are missing." : "Evidence is insufficient for a supported conclusion.",
        ...(top?.contradictory.length ? ["Contradictory findings are present; alternatives remain unresolved."] : [])
      ]
    };
  }

  const evidenceIds = [
    ...(top.hypothesis.evidenceIds ?? []),
    ...top.matched.flatMap(id => diagnosticCase.findings.find(f => f.id === id)?.evidenceIds ?? [])
  ];
  const provenanceIds = diagnosticCase.findings
    .filter(f => top.matched.includes(f.id))
    .flatMap(f => (f.provenance ?? []).map(p => p.id));

  return {
    caseId: diagnosticCase.id,
    status: top.contradictory.length ? "conflicted" : "supported",
    hypothesisId: top.hypothesis.id, failureModeId: top.hypothesis.failureModeId,
    affectedComponentId: top.hypothesis.affectedComponentId,
    repairId: top.contradictory.length ? undefined : top.hypothesis.repairId,
    confidence: top.score, matchedFindingIds: top.matched, missingFindingIds: top.missing,
    contradictoryFindingIds: top.contradictory, evidenceIds: unique(evidenceIds),
    provenanceIds: unique(provenanceIds),
    rationale: [
      "Conclusion is based on applicable findings rather than a DTC alone.",
      "Confidence combines hypothesis strength, finding reliability, and evidence quality.",
      ...(top.hypothesis.rationale ? [top.hypothesis.rationale] : []),
      ...(top.contradictory.length ? ["Contradictory evidence prevents an unqualified repair recommendation."] : [])
    ]
  };
}
