import type { NodeType, ConfidenceBand } from "./vkng.js";
import type { EvidenceRecord, ProvenanceRecord } from "./provenance.js";
import type { ValidationIssue } from "./validation.js";

export type VisionObservationKind = "object_detection"|"part_identification"|"text_recognition"|"damage_detection"|"modification_detection"|"presence_detection"|"absence_detection"|"measurement";
export interface BoundingBox { x:number; y:number; width:number; height:number; }
export interface VisionObservation {
  id:string; vehicleId:string; kind:VisionObservationKind; observedAt:string; imageRef:string;
  subjectType?:NodeType; subjectId?:string; label:string; confidence:number; boundingBox?:BoundingBox;
  attributes?:Record<string, unknown>; evidenceIds?:string[]; provenanceIds?:string[];
}
export interface VisionCandidate { id:string; nodeType:NodeType; label:string; score:number; rationale?:string; }
export interface VisionPartHypothesis {
  observationId:string; candidates:VisionCandidate[]; selectedCandidateId?:string;
  confidence:number|null; band:ConfidenceBand; requiresContext:boolean; rationale:string;
}
export interface VisionGroundingResult {
  observationId:string; vehicleId:string; matchedNodeId?:string; matchedNodeType?:NodeType;
  confidence:number|null; status:"grounded"|"ambiguous"|"unresolved"; candidateIds:string[];
  evidenceIds:string[]; provenanceIds:string[]; rationale:string;
}
export function validateVisionObservation(observation:VisionObservation,evidence:EvidenceRecord[]=[],provenance:ProvenanceRecord[]=[]):ValidationIssue[] {
  const issues:ValidationIssue[]=[];
  if(!observation.id.trim()) issues.push({severity:"error",code:"MISSING_VISION_OBSERVATION_ID",message:"Vision observation id is required.",path:"id"});
  if(!observation.vehicleId.trim()) issues.push({severity:"error",code:"MISSING_VISION_VEHICLE_ID",message:"Vision observations must identify a vehicle.",path:"vehicleId"});
  if(!observation.imageRef.trim()) issues.push({severity:"error",code:"MISSING_VISION_IMAGE_REF",message:"Vision observations must reference an image.",path:"imageRef"});
  if(!observation.label.trim()) issues.push({severity:"error",code:"MISSING_VISION_LABEL",message:"Vision observations must have a label.",path:"label"});
  if(!Number.isFinite(observation.confidence)||observation.confidence<0||observation.confidence>1) issues.push({severity:"error",code:"INVALID_VISION_CONFIDENCE",message:"Vision confidence must be between 0 and 1.",path:"confidence"});
  if(Number.isNaN(Date.parse(observation.observedAt))) issues.push({severity:"error",code:"INVALID_VISION_OBSERVED_AT",message:"observedAt must be an ISO date/time.",path:"observedAt"});
  if(observation.boundingBox){const b=observation.boundingBox;if(![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<0||b.height<0)issues.push({severity:"error",code:"INVALID_VISION_BOUNDING_BOX",message:"Bounding box values must be finite and dimensions non-negative.",path:"boundingBox"});}
  const evidenceIds=new Set(evidence.map(e=>e.id)); for(const id of observation.evidenceIds??[]) if(!evidenceIds.has(id)) issues.push({severity:"error",code:"ORPHAN_VISION_EVIDENCE_REFERENCE",message:"Vision evidence "+id+" does not exist.",path:"evidenceIds"});
  const provenanceIds=new Set(provenance.map(p=>p.id)); for(const id of observation.provenanceIds??[]) if(!provenanceIds.has(id)) issues.push({severity:"error",code:"ORPHAN_VISION_PROVENANCE_REFERENCE",message:"Vision provenance "+id+" does not exist.",path:"provenanceIds"});
  return issues;
}
export function buildVisionHypothesis(observation:VisionObservation,candidates:VisionCandidate[]):VisionPartHypothesis {
  const ranked=[...candidates].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)); const top=ranked[0], second=ranked[1];
  const margin=top&&second?top.score-second.score:top?.score??0; const grounded=!!top&&top.score>=.9&&(!second||margin>=.1);
  const confidence=top?Math.max(0,Math.min(1,grounded?top.score:margin)):null;
  return {observationId:observation.id,candidates:ranked,selectedCandidateId:grounded?top.id:undefined,confidence,
    band:confidence==null?"unknown":confidence>=.95?"verified":confidence>=.8?"high":confidence>=.6?"medium":"low",
    requiresContext:!grounded,rationale:!top?"No candidate could be grounded.":grounded?"Visual candidate is sufficiently separated from alternatives for grounding.":"Visual evidence is ambiguous; vehicle and ontology context is required before identity is asserted."};
}
export function groundVisionObservation(observation:VisionObservation,candidates:VisionCandidate[]):VisionGroundingResult {
  const h=buildVisionHypothesis(observation,candidates); const selected=h.selectedCandidateId?candidates.find(c=>c.id===h.selectedCandidateId):undefined;
  const status=selected?"grounded":candidates.length?"ambiguous":"unresolved";
  return {observationId:observation.id,vehicleId:observation.vehicleId,matchedNodeId:selected?.id,matchedNodeType:selected?.nodeType,
    confidence:h.confidence,status,candidateIds:candidates.map(c=>c.id),evidenceIds:observation.evidenceIds??[],provenanceIds:observation.provenanceIds??[],
    rationale:status==="grounded"?"Vision candidate grounded with explicit confidence and candidate separation; VKNG context can validate vehicle-specific meaning.":status==="ambiguous"?"Multiple visual candidates remain plausible; do not treat the observation as a confirmed part identity.":"No visual candidate is available."};
}