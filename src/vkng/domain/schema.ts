import { PREDICATES, type NodeType, type Predicate } from "./vkng.js";
export interface PredicateDefinition {
  predicate: Predicate; domain: NodeType[]; range: NodeType[]; inverse?: Predicate;
  symmetric?: boolean; transitive?: boolean; selfRelationAllowed?: boolean; requiresEvidence?: boolean;
}
const d=(predicate:Predicate,domain:NodeType[],range:NodeType[],extra:Partial<PredicateDefinition>={}):PredicateDefinition=>({predicate,domain,range,selfRelationAllowed:false,...extra});
export const PREDICATE_DEFINITIONS:Record<Predicate,PredicateDefinition>={
  HAS_COMPONENT:d("HAS_COMPONENT",["vehicle","vehicle_configuration","system"],["component","part"]),
  BELONGS_TO_SYSTEM:d("BELONGS_TO_SYSTEM",["component","part"],["system"]),
  FITS:d("FITS",["part"],["vehicle","vehicle_configuration"]),
  COMPATIBLE_WITH:d("COMPATIBLE_WITH",["part","vehicle","vehicle_configuration"],["part","vehicle","vehicle_configuration"],{symmetric:true}),
  INCOMPATIBLE_WITH:d("INCOMPATIBLE_WITH",["part","vehicle","vehicle_configuration"],["part","vehicle","vehicle_configuration"],{symmetric:true,requiresEvidence:true}),
  REQUIRES:d("REQUIRES",["part","fitment_rule","diagnostic_test","repair"],["part","component","modification","diagnostic_test","repair"]),
  RECOMMENDS:d("RECOMMENDS",["fitment_rule","diagnostic_test","repair","maintenance_service"],["part","diagnostic_test","repair","maintenance_service"]),
  REPLACES:d("REPLACES",["part","component","repair"],["part","component"]),
  SUPERSEDES:d("SUPERSEDES",["part","component"],["part","component"],{inverse:"REPLACED_BY"}),
  REPLACED_BY:d("REPLACED_BY",["part","component"],["part","component"],{inverse:"SUPERSEDES"}),
  DEPENDS_ON:d("DEPENDS_ON",["component","part","system","diagnostic_test"],["component","part","system","diagnostic_test"]),
  CAUSES:d("CAUSES",["component","part","dtc","symptom","modification","failure_mode"],["dtc","symptom","failure_mode"]),
  SYMPTOM_OF:d("SYMPTOM_OF",["symptom"],["component","part","system","dtc","failure_mode"]),
  DIAGNOSED_BY:d("DIAGNOSED_BY",["dtc","symptom","inspection"],["diagnostic_test","repair"]),
  REPAIRED_BY:d("REPAIRED_BY",["component","part","vehicle"],["repair","maintenance_service"]),
  MAINTAINED_BY:d("MAINTAINED_BY",["vehicle","component","system"],["maintenance_service","maintenance_record"]),
  MODIFIED_BY:d("MODIFIED_BY",["vehicle","component","system"],["modification"]),
  INSTALLED_ON:d("INSTALLED_ON",["part","component"],["vehicle","vehicle_configuration"]),
  REMOVED_FROM:d("REMOVED_FROM",["part","component"],["vehicle","vehicle_configuration"]),
  MEASURED_BY:d("MEASURED_BY",["measurement"],["diagnostic_test","inspection"]),
  CONNECTED_TO:d("CONNECTED_TO",["component","part","system"],["component","part","system"],{symmetric:true}),
  CONTROLLED_BY:d("CONTROLLED_BY",["component","system"],["component","system"]),
  POWERED_BY:d("POWERED_BY",["component","system"],["component","system"]),
  USES_FLUID:d("USES_FLUID",["vehicle","system","component"],["fluid"]),
  USES_PART:d("USES_PART",["vehicle","vehicle_configuration","system","component"],["part"]),
  HAS_SPECIFICATION:d("HAS_SPECIFICATION",["vehicle","vehicle_configuration","system","component","part"],["specification"]),
  HAS_MEASUREMENT:d("HAS_MEASUREMENT",["vehicle","component","part","inspection"],["measurement"]),
  HAS_HISTORY:d("HAS_HISTORY",["vehicle","vehicle_configuration","part","component"],["maintenance_record","modification","observation"]),
  HAS_FINDING:d("HAS_FINDING",["inspection","diagnostic_test"],["observation","measurement","symptom"]),
  HAS_SYMPTOM:d("HAS_SYMPTOM",["vehicle","inspection","diagnostic_test"],["symptom"]),
  HAS_DTC:d("HAS_DTC",["vehicle","inspection","diagnostic_test"],["dtc"]),
  AFFECTS_FITMENT:d("AFFECTS_FITMENT",["modification"],["fitment_rule","part","vehicle","vehicle_configuration"]),
  OBSERVED_ON:d("OBSERVED_ON",["observation"],["vehicle","vehicle_configuration","component","part"])
};
export function validatePredicateDefinitions():string[]{return PREDICATES.filter(p=>!PREDICATE_DEFINITIONS[p]||!PREDICATE_DEFINITIONS[p].domain.length||!PREDICATE_DEFINITIONS[p].range.length);}
export function isKnownNodeType(type:string):type is NodeType{return ["vehicle","vehicle_configuration","system","component","part","fitment_rule","modification","maintenance_service","maintenance_record","dtc","symptom","diagnostic_test","repair","inspection","measurement","trip","observation","source","evidence","fluid","specification","failure_mode"].includes(type);}
