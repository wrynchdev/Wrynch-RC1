import type {Condition,ConditionResult} from "./conditions.js";
import {evaluateCondition} from "./conditions.js";
import type {FitmentStatus,VehicleState} from "./vkng.js";
import type {EvidenceRecord,ProvenanceRecord} from "./provenance.js";
import {evidenceQuality,evidenceSupportsHighImpactClaim} from "./provenance.js";

export interface ConfigurationFitmentRule{id:string;partId:string;status:FitmentStatus;confidence:number|null;when?:Condition;unless?:Condition;requirements?:string[];source?:string;evidence?:string;evidenceIds?:string[];provenance?:ProvenanceRecord[];}
export interface FitmentConclusion{partId:string;status:FitmentStatus;confidence:number|null;applicableRuleIds:string[];matchedConditions:ConditionResult[];unmetConditions:ConditionResult[];rationale:string[];evidenceIds:string[];provenanceIds:string[];}
const rank:Record<FitmentStatus,number>={incompatible:5,modification_required:4,conditional:3,direct:2,unknown:1};
const HIGH_IMPACT=new Set<FitmentStatus>(["incompatible","modification_required"]);

function check(state:VehicleState,r:ConfigurationFitmentRule){const matched:ConditionResult[]=[],unmet:ConditionResult[]=[];if(r.when){const x=evaluateCondition(state,r.when);(x.matched?matched:unmet).push(x);}if(r.unless){const x=evaluateCondition(state,r.unless);(x.matched?unmet:matched).push(x);}return{ok:unmet.length===0,matched,unmet};}
function linkedEvidence(rule:ConfigurationFitmentRule,evidence:EvidenceRecord[]):EvidenceRecord[]{const ids=new Set(rule.evidenceIds??[]);return evidence.filter(item=>ids.has(item.id));}
function effectiveConfidence(rule:ConfigurationFitmentRule,evidence:EvidenceRecord[]):number|null{
 const raw=rule.confidence==null?null:Math.max(0,Math.min(1,rule.confidence));
 const linked=linkedEvidence(rule,evidence);
 if(!linked.length)return raw;
 const quality=Math.max(...linked.map(item=>evidenceQuality(item.type,item.confidence).score));
 return raw==null?quality:Math.min(raw,quality);
}
function highImpactSupported(rule:ConfigurationFitmentRule,evidence:EvidenceRecord[]):boolean{
 if(!HIGH_IMPACT.has(rule.status))return true;
 return evidenceSupportsHighImpactClaim(linkedEvidence(rule,evidence));
}

export function evaluatePartFitment(state:VehicleState,partId:string,rules:ConfigurationFitmentRule[],evidence:EvidenceRecord[]=[]):FitmentConclusion{
 const evaluated=rules.filter(r=>r.partId===partId).map(rule=>({rule,result:check(state,rule),confidence:effectiveConfidence(rule,evidence),supported:highImpactSupported(rule,evidence)}));
 const applicable=evaluated.filter(x=>x.result.ok);
 const supported=applicable.filter(x=>x.supported);
 const unsupportedHighImpact=applicable.filter(x=>!x.supported);
 if(!supported.length)return{
   partId,status:"unknown",confidence:null,applicableRuleIds:applicable.map(x=>x.rule.id),
   matchedConditions:applicable.flatMap(x=>x.result.matched),unmetConditions:[],
   rationale:unsupportedHighImpact.length?["Applicable high-impact fitment rule(s) lacked strong supporting evidence; unknown is not compatibility."]:["No applicable fitment rule was found; unknown is not compatibility."],
   evidenceIds:applicable.flatMap(x=>x.rule.evidenceIds??[]),provenanceIds:applicable.flatMap(x=>(x.rule.provenance??[]).map(p=>p.id))
 };
 const selected=[...supported].sort((a,b)=>(rank[b.rule.status]-rank[a.rule.status])||((b.confidence??-1)-(a.confidence??-1)))[0];
 const linked=linkedEvidence(selected.rule,evidence);
 const quality=linked.length?Math.max(...linked.map(item=>evidenceQuality(item.type,item.confidence).score)):null;
 const confidence=selected.confidence;
 return{partId,status:selected.rule.status,confidence,applicableRuleIds:applicable.map(x=>x.rule.id),matchedConditions:applicable.flatMap(x=>x.result.matched),unmetConditions:[],rationale:["Applicable rule "+selected.rule.id+" produced "+selected.rule.status+"." ,...(quality!=null?["Evidence quality capped conclusion confidence at "+quality.toFixed(2)+"."]:[]),...(selected.rule.evidence?["Evidence: "+selected.rule.evidence]:[])],evidenceIds:applicable.flatMap(x=>x.rule.evidenceIds??[]),provenanceIds:applicable.flatMap(x=>(x.rule.provenance??[]).map(p=>p.id))};
}