import type { FitmentStatus, ConfidenceBand } from "./vkng.js";
import type { ValidationIssue } from "./validation.js";

export const EVIDENCE_TYPES = ["manufacturer","oem_catalog","service_manual","parts_catalog","aftermarket_catalog","inspection","observation","diagnostic","repair_record","maintenance_record","user_report","inference"] as const;
export type EvidenceType = typeof EVIDENCE_TYPES[number];
export type ProvenanceTargetType = "assertion" | "fitment_rule" | "state_event" | "fitment_conclusion" | "diagnostic_finding" | "diagnostic_hypothesis" | "diagnostic_conclusion";

export interface EvidenceRecord {
  id: string; sourceId: string; type: EvidenceType; capturedAt: string;
  validFrom?: string; validTo?: string; uri?: string; documentRef?: string;
  excerpt?: string; contentHash?: string; confidence?: number | null;
  vehicleId?: string; subjectId?: string;
}
export interface ProvenanceRecord {
  id: string; targetType: ProvenanceTargetType; targetId: string;
  evidenceIds: string[]; sourceIds?: string[]; assertion?: string;
  status?: FitmentStatus; confidence?: number | null; rationale?: string;
}
export interface EvidenceQuality { score:number; band:ConfidenceBand; label:"authoritative"|"strong"|"moderate"|"weak"|"unknown"; }

const TYPE_SCORE: Record<EvidenceType,number> = {
  manufacturer:1, oem_catalog:.98, service_manual:.98, parts_catalog:.95,
  aftermarket_catalog:.85, inspection:.85, diagnostic:.82, repair_record:.8,
  maintenance_record:.78, observation:.65, user_report:.5, inference:.25
};

export function evidenceQuality(type:EvidenceType, confidence?:number|null):EvidenceQuality {
  const score=Math.max(0,Math.min(1,confidence==null?TYPE_SCORE[type]:Math.min(TYPE_SCORE[type],confidence)));
  const band:ConfidenceBand=score>=.95?"verified":score>=.8?"high":score>=.6?"medium":score>0?"low":"unknown";
  const label:EvidenceQuality["label"]=score>=.95?"authoritative":score>=.8?"strong":score>=.6?"moderate":score>0?"weak":"unknown";
  return {score,band,label};
}
export function validateEvidence(e:EvidenceRecord):ValidationIssue[] {
  const i:ValidationIssue[]=[];
  if(!e.id.trim()) i.push({severity:"error",code:"MISSING_EVIDENCE_ID",message:"Evidence id is required.",path:"id"});
  if(!e.sourceId.trim()) i.push({severity:"error",code:"MISSING_EVIDENCE_SOURCE",message:"Evidence must reference a source.",path:"sourceId"});
  if(!EVIDENCE_TYPES.includes(e.type)) i.push({severity:"error",code:"UNKNOWN_EVIDENCE_TYPE",message:"Unknown evidence type: "+e.type,path:"type"});
  if(Number.isNaN(Date.parse(e.capturedAt))) i.push({severity:"error",code:"INVALID_CAPTURED_AT",message:"capturedAt must be an ISO date/time.",path:"capturedAt"});
  if(e.validFrom&&e.validTo&&Date.parse(e.validTo)<Date.parse(e.validFrom)) i.push({severity:"error",code:"INVALID_EVIDENCE_INTERVAL",message:"validTo cannot precede validFrom.",path:"validTo"});
  if(e.confidence!=null&&(!Number.isFinite(e.confidence)||e.confidence<0||e.confidence>1)) i.push({severity:"error",code:"INVALID_EVIDENCE_CONFIDENCE",message:"Evidence confidence must be between 0 and 1.",path:"confidence"});
  if(!e.uri&&!e.documentRef&&!e.excerpt&&e.type!=="observation"&&e.type!=="user_report") i.push({severity:"warning",code:"EVIDENCE_WITHOUT_REFERENCE",message:"Evidence should include a URI, document reference, or excerpt when available.",path:"uri"});
  return i;
}
export function validateProvenance(r:ProvenanceRecord,evidence:EvidenceRecord[]):ValidationIssue[] {
  const i:ValidationIssue[]=[];
  if(!r.id.trim()) i.push({severity:"error",code:"MISSING_PROVENANCE_ID",message:"Provenance id is required.",path:"id"});
  if(!r.targetId.trim()) i.push({severity:"error",code:"MISSING_PROVENANCE_TARGET",message:"Provenance targetId is required.",path:"targetId"});
  if(!r.evidenceIds.length) i.push({severity:"error",code:"MISSING_PROVENANCE_EVIDENCE",message:"High-value claims must reference at least one evidence record.",path:"evidenceIds"});
  const ids=new Set(evidence.map(e=>e.id));
  r.evidenceIds.forEach((id,n)=>{if(!ids.has(id))i.push({severity:"error",code:"ORPHAN_EVIDENCE_REFERENCE",message:"Evidence "+id+" does not exist.",path:"evidenceIds["+n+"]"});});
  if(r.confidence!=null&&(!Number.isFinite(r.confidence)||r.confidence<0||r.confidence>1))i.push({severity:"error",code:"INVALID_PROVENANCE_CONFIDENCE",message:"Provenance confidence must be between 0 and 1.",path:"confidence"});
  return i;
}
export function maxEvidenceConfidence(evidence:EvidenceRecord[]):number|null {
  return evidence.length?Math.max(...evidence.map(e=>evidenceQuality(e.type,e.confidence).score)):null;
}
export function evidenceSupportsHighImpactClaim(evidence:EvidenceRecord[]):boolean {
  return evidence.some(e=>evidenceQuality(e.type,e.confidence).score>=.8);
}
export function evidenceValidAt(evidence:EvidenceRecord, asOf:string):boolean {
  const t=Date.parse(asOf);
  if(Number.isNaN(t)||Date.parse(evidence.capturedAt)>t)return false;
  if(evidence.validFrom&&Date.parse(evidence.validFrom)>t)return false;
  if(evidence.validTo&&Date.parse(evidence.validTo)<t)return false;
  return true;
}
export function validateHighImpactClaim(status:FitmentStatus, evidence:EvidenceRecord[]):ValidationIssue[] {
  if(status==="unknown"||status==="direct"||status==="conditional")return [];
  if(!evidence.length)return [{severity:"error",code:"HIGH_IMPACT_CLAIM_WITHOUT_EVIDENCE",message:"High-impact fitment claims require evidence."}];
  if(!evidenceSupportsHighImpactClaim(evidence))return [{severity:"error",code:"HIGH_IMPACT_CLAIM_WITH_WEAK_EVIDENCE",message:"High-impact fitment claims require at least one strong evidence record."}];
  return [];
}
