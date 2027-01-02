import { assessFitment, type FitmentAssessment, type FitmentRule, type VehicleState } from "./vkng.js";

export interface FitmentCandidate { partId:string; rule:FitmentRule; }
export interface FitmentExplanation extends FitmentAssessment { partId:string; evidenceQuality:"strong"|"mixed"|"weak"|"none"; }

export function evaluateStaticFitment(_state:VehicleState,candidate:FitmentCandidate):FitmentExplanation {
  const assessment=assessFitment([candidate.rule]);
  const evidenceQuality=candidate.rule.evidence&&candidate.rule.source?"strong":candidate.rule.evidence||candidate.rule.source?"mixed":candidate.rule.confidence!=null?"weak":"none";
  return {...assessment,partId:candidate.partId,evidenceQuality};
}

const statusRank={incompatible:5,modification_required:4,conditional:3,direct:2,unknown:1};
export function rankFitmentCandidates(state:VehicleState,candidates:FitmentCandidate[]):FitmentExplanation[] {
  return candidates.map(c=>evaluateStaticFitment(state,c)).sort((a,b)=>statusRank[b.status]-statusRank[a.status]||(b.confidence??-1)-(a.confidence??-1));
}
