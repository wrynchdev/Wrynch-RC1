import type { EvidenceRecord, ProvenanceRecord } from "./provenance.js";
import type { VehicleState } from "./vkng.js";
import type { ConfigurationFitmentRule, FitmentConclusion } from "./fitment-engine.js";
import { evaluatePartFitment } from "./fitment-engine.js";
import type { GraphEdge, VehicleGraph } from "./graph.js";

export interface PartSubstitution {
  id: string;
  replacementPartId: string;
  replacedPartId: string;
  relation: "supersedes" | "replaced_by";
  effectiveFrom?: string;
  effectiveTo?: string;
  confidence?: number | null;
  evidenceIds?: string[];
  provenance?: ProvenanceRecord[];
  notes?: string;
}

export interface ReplacementChain {
  originalPartId: string;
  asOf?: string;
  chain: string[];
  terminalPartId: string;
  substitutions: PartSubstitution[];
  status: "resolved" | "ambiguous" | "cycle_detected" | "unresolved";
  rationale: string[];
  evidenceIds: string[];
  provenanceIds: string[];
}

export interface ReplacementCandidate {
  partId: string;
  depth: number;
  substitutions: PartSubstitution[];
  fitment?: FitmentConclusion;
}

export interface ReplacementResolution {
  originalPartId: string;
  asOf?: string;
  candidates: ReplacementCandidate[];
  selectedPartId?: string;
  status: "resolved" | "ambiguous" | "no_replacement";
  rationale: string[];
  evidenceIds: string[];
  provenanceIds: string[];
}

function edgeActive(edge: GraphEdge, asOf?: string): boolean {
  if (!asOf) return true;
  const at = new Date(asOf).getTime();
  if (!Number.isFinite(at)) throw new Error("asOf must be a valid timestamp.");
  if (edge.validFrom && new Date(edge.validFrom).getTime() > at) return false;
  if (edge.validTo && new Date(edge.validTo).getTime() < at) return false;
  return true;
}

function edgeToSubstitution(edge: GraphEdge): PartSubstitution | null {
  if (edge.predicate === "SUPERSEDES") {
    return {
      id: `supersedes:${edge.subjectId}->${edge.objectId}`,
      replacementPartId: edge.subjectId,
      replacedPartId: edge.objectId,
      relation: "supersedes",
      effectiveFrom: edge.validFrom,
      effectiveTo: edge.validTo,
      confidence: edge.confidence,
      evidenceIds: edge.evidence ? [edge.evidence] : []
    };
  }
  if (edge.predicate === "REPLACED_BY") {
    return {
      id: `replaced-by:${edge.subjectId}->${edge.objectId}`,
      replacementPartId: edge.objectId,
      replacedPartId: edge.subjectId,
      relation: "replaced_by",
      effectiveFrom: edge.validFrom,
      effectiveTo: edge.validTo,
      confidence: edge.confidence,
      evidenceIds: edge.evidence ? [edge.evidence] : []
    };
  }
  return null;
}

function nextSubstitutions(graph: VehicleGraph, partId: string, asOf?: string): PartSubstitution[] {
  return graph.allEdges()
    .filter(edge => edgeActive(edge, asOf))
    .map(edgeToSubstitution)
    .filter((item): item is PartSubstitution => item !== null && item.replacedPartId === partId)
    .sort((a, b) => a.replacementPartId.localeCompare(b.replacementPartId) || a.id.localeCompare(b.id));
}

export function resolveReplacementChain(graph: VehicleGraph, partId: string, asOf?: string, maxDepth = 20): ReplacementChain {
  if (!partId) throw new Error("partId is required.");
  if (maxDepth < 1) throw new Error("maxDepth must be at least 1.");

  const chain = [partId];
  const substitutions: PartSubstitution[] = [];
  const evidenceIds = new Set<string>();
  const provenanceIds = new Set<string>();
  const visited = new Set<string>([partId]);
  let current = partId;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const next = nextSubstitutions(graph, current, asOf);
    if (!next.length) {
      return {
        originalPartId: partId,
        asOf,
        chain,
        terminalPartId: current,
        substitutions,
        status: substitutions.length ? "resolved" : "unresolved",
        rationale: substitutions.length
          ? [`Resolved ${substitutions.length} replacement step(s) to ${current}.`]
          : ["No active replacement relationship was found."],
        evidenceIds: [...evidenceIds],
        provenanceIds: [...provenanceIds]
      };
    }

    if (next.length > 1) {
      for (const item of next) {
        for (const id of item.evidenceIds ?? []) evidenceIds.add(id);
        for (const p of item.provenance ?? []) provenanceIds.add(p.id);
      }
      return {
        originalPartId: partId,
        asOf,
        chain,
        terminalPartId: current,
        substitutions,
        status: "ambiguous",
        rationale: [`Multiple active replacements were found for ${current}; replacement identity is ambiguous.`],
        evidenceIds: [...evidenceIds],
        provenanceIds: [...provenanceIds]
      };
    }

    const step = next[0];
    for (const id of step.evidenceIds ?? []) evidenceIds.add(id);
    for (const p of step.provenance ?? []) provenanceIds.add(p.id);

    if (visited.has(step.replacementPartId)) {
      return {
        originalPartId: partId,
        asOf,
        chain,
        terminalPartId: current,
        substitutions,
        status: "cycle_detected",
        rationale: [`Replacement cycle detected at ${step.replacementPartId}; chain was not resolved.`],
        evidenceIds: [...evidenceIds],
        provenanceIds: [...provenanceIds]
      };
    }

    visited.add(step.replacementPartId);
    substitutions.push(step);
    chain.push(step.replacementPartId);
    current = step.replacementPartId;
  }

  return {
    originalPartId: partId,
    asOf,
    chain,
    terminalPartId: current,
    substitutions,
    status: "ambiguous",
    rationale: [`Replacement chain exceeded the maximum depth of ${maxDepth}.`],
    evidenceIds: [...evidenceIds],
    provenanceIds: [...provenanceIds]
  };
}

export function resolveCompatibleReplacement(
  graph: VehicleGraph,
  state: VehicleState,
  partId: string,
  rules: ConfigurationFitmentRule[],
  evidence: EvidenceRecord[] = [],
  asOf?: string
): ReplacementResolution {
  const root = resolveReplacementChain(graph, partId, asOf);
  if (root.status === "cycle_detected" || root.status === "ambiguous" || root.status === "unresolved") {
    return {
      originalPartId: partId,
      asOf,
      candidates: [],
      status: root.status === "unresolved" ? "no_replacement" : root.status === "cycle_detected" ? "ambiguous" : root.status,
      rationale: root.rationale,
      evidenceIds: root.evidenceIds,
      provenanceIds: root.provenanceIds
    };
  }

  const candidates: ReplacementCandidate[] = [];
  for (let i = 1; i < root.chain.length; i += 1) {
    const candidatePartId = root.chain[i];
    candidates.push({
      partId: candidatePartId,
      depth: i,
      substitutions: root.substitutions.slice(0, i),
      fitment: evaluatePartFitment(state, candidatePartId, rules, evidence)
    });
  }

  const compatible = candidates.filter(candidate =>
    candidate.fitment?.status === "direct" ||
    candidate.fitment?.status === "conditional" ||
    candidate.fitment?.status === "modification_required"
  );

  const rationale = [...root.rationale];
  if (!compatible.length) {
    rationale.push("No replacement in the active chain has a compatible fitment conclusion; unknown is not compatibility.");
    return {
      originalPartId: partId,
      asOf,
      candidates,
      status: "no_replacement",
      rationale,
      evidenceIds: [...new Set(candidates.flatMap(c => c.fitment?.evidenceIds ?? []).concat(root.evidenceIds))],
      provenanceIds: [...new Set(candidates.flatMap(c => c.fitment?.provenanceIds ?? []).concat(root.provenanceIds))]
    };
  }

  const best = [...compatible].sort((a, b) =>
    (b.fitment?.status === "direct" ? 3 : b.fitment?.status === "conditional" ? 2 : 1) -
    (a.fitment?.status === "direct" ? 3 : a.fitment?.status === "conditional" ? 2 : 1) ||
    (b.fitment?.confidence ?? -1) - (a.fitment?.confidence ?? -1) ||
    a.depth - b.depth ||
    a.partId.localeCompare(b.partId)
  )[0];

  rationale.push(`Selected ${best.partId} as the best compatible replacement based on fitment status, confidence, and chain depth.`);
  return {
    originalPartId: partId,
    asOf,
    candidates,
    selectedPartId: best.partId,
    status: "resolved",
    rationale,
    evidenceIds: [...new Set(candidates.flatMap(c => c.fitment?.evidenceIds ?? []).concat(root.evidenceIds))],
    provenanceIds: [...new Set(candidates.flatMap(c => c.fitment?.provenanceIds ?? []).concat(root.provenanceIds))]
  };
}
