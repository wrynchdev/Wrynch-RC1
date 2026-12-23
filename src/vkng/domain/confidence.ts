import type { EvidenceRecord, ProvenanceRecord } from "./provenance.js";
import { evidenceQuality } from "./provenance.js";
import type { GraphEdge, VehicleGraph } from "./graph.js";

export interface ConfidenceTrace {
  id: string;
  targetId: string;
  targetType: "edge" | "assertion";
  baseConfidence: number | null;
  evidenceConfidence: number | null;
  propagatedConfidence: number | null;
  evidenceIds: string[];
  provenanceIds: string[];
  rationale: string[];
}

export interface GraphConfidenceOptions {
  includeUnknown?: boolean;
  maxDepth?: number;
}

function clamp(value: number | null | undefined): number | null {
  return value == null ? null : Math.max(0, Math.min(1, value));
}

function edgeEvidence(edge: GraphEdge, evidence: EvidenceRecord[]): EvidenceRecord[] {
  return edge.evidence ? evidence.filter(item => item.id === edge.evidence) : [];
}

/**
 * Calculates a conservative confidence for a graph assertion.
 * Evidence can cap, but never inflate, the assertion confidence.
 */
export function propagateEdgeConfidence(
  edge: GraphEdge,
  evidence: EvidenceRecord[] = [],
  provenance: ProvenanceRecord[] = []
): ConfidenceTrace {
  const base = clamp(edge.confidence);
  const linked = edgeEvidence(edge, evidence);
  const evidenceConfidence = linked.length
    ? Math.max(...linked.map(item => evidenceQuality(item.type, item.confidence).score))
    : null;
  const propagated = base == null
    ? evidenceConfidence
    : evidenceConfidence == null
      ? base
      : Math.min(base, evidenceConfidence);

  const provenanceIds = provenance
    .filter(item => item.targetId === `${edge.subjectId}:${edge.predicate}:${edge.objectId}` || item.targetId === edge.subjectId)
    .map(item => item.id);

  const rationale: string[] = [];
  if (base == null) rationale.push("No explicit assertion confidence was supplied.");
  if (evidenceConfidence == null) rationale.push("No linked evidence confidence was available.");
  if (base != null && evidenceConfidence != null && evidenceConfidence < base) {
    rationale.push(`Evidence quality capped confidence at ${evidenceConfidence.toFixed(2)}.`);
  }
  if (propagated == null) rationale.push("Confidence remains unknown rather than being inferred.");

  return {
    id: `confidence:${edge.subjectId}:${edge.predicate}:${edge.objectId}`,
    targetId: `${edge.subjectId}:${edge.predicate}:${edge.objectId}`,
    targetType: "edge",
    baseConfidence: base,
    evidenceConfidence,
    propagatedConfidence: propagated,
    evidenceIds: linked.map(item => item.id),
    provenanceIds,
    rationale
  };
}

export function propagateGraphConfidence(
  graph: VehicleGraph,
  evidence: EvidenceRecord[] = [],
  provenance: ProvenanceRecord[] = [],
  options: GraphConfidenceOptions = {}
): ConfidenceTrace[] {
  const maxDepth = options.maxDepth ?? 1;
  if (maxDepth < 1) throw new Error("maxDepth must be at least 1.");

  const traces = graph.allEdges().map(edge => propagateEdgeConfidence(edge, evidence, provenance));
  if (maxDepth === 1) return options.includeUnknown ? traces : traces.filter(item => item.propagatedConfidence != null);

  // Multi-hop propagation uses the weakest link in a path. This never creates
  // confidence from an otherwise unknown edge.
  const adjacency = new Map<string, GraphEdge[]>();
  for (const edge of graph.allEdges()) {
    const list = adjacency.get(edge.subjectId) ?? [];
    list.push(edge);
    adjacency.set(edge.subjectId, list);
  }

  const propagated = [...traces];
  for (const start of graph.allNodes()) {
    const queue: Array<{ nodeId: string; depth: number; confidence: number }> = [];
    for (const edge of adjacency.get(start.id) ?? []) {
      const c = traces.find(t => t.targetId === `${edge.subjectId}:${edge.predicate}:${edge.objectId}`)?.propagatedConfidence;
      if (c != null) queue.push({ nodeId: edge.objectId, depth: 1, confidence: c });
    }
    while (queue.length) {
      const current = queue.shift()!;
      if (current.depth >= maxDepth) continue;
      for (const edge of adjacency.get(current.nodeId) ?? []) {
        const edgeTrace = traces.find(t => t.targetId === `${edge.subjectId}:${edge.predicate}:${edge.objectId}`);
        if (edgeTrace?.propagatedConfidence == null) continue;
        const confidence = Math.min(current.confidence, edgeTrace.propagatedConfidence);
        const id = `path:${start.id}->${edge.objectId}:${current.depth + 1}`;
        propagated.push({
          id,
          targetId: `${start.id}->${edge.objectId}`,
          targetType: "edge",
          baseConfidence: null,
          evidenceConfidence: confidence,
          propagatedConfidence: confidence,
          evidenceIds: edgeTrace.evidenceIds,
          provenanceIds: edgeTrace.provenanceIds,
          rationale: [`Multi-hop confidence uses the weakest link across ${current.depth + 1} graph edge(s).`]
        });
        queue.push({ nodeId: edge.objectId, depth: current.depth + 1, confidence });
      }
    }
  }
  return options.includeUnknown ? propagated : propagated.filter(item => item.propagatedConfidence != null);
}
