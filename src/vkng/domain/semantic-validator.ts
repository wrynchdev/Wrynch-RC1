import type { GraphEdge, VehicleGraph } from "./graph.js";
import { PREDICATE_DEFINITIONS, type PredicateDefinition } from "./schema.js";
import { PREDICATES } from "./vkng.js";
import type { ValidationIssue } from "./validation.js";
export interface SemanticValidationOptions{requireInverseEdges?:boolean;requireSymmetricEdges?:boolean;}
const accepts=(type:string,expected:string[])=>expected.includes(type);
export function validateEdgeSemantics(graph:VehicleGraph,edge:GraphEdge):ValidationIssue[]{
 const def:PredicateDefinition|undefined=PREDICATE_DEFINITIONS[edge.predicate];
 if(!def)return[{severity:"error",code:"UNKNOWN_PREDICATE_SCHEMA",message:"No semantic definition exists for "+edge.predicate,path:"predicate"}];
 const source=graph.getNode(edge.subjectId),target=graph.getNode(edge.objectId);
 if(!source||!target)return[{severity:"error",code:"MISSING_ENDPOINT",message:"Every edge endpoint must reference an existing node.",path:"edge"}];
 const issues:ValidationIssue[]=[];
 if(!accepts(source.type,def.domain))issues.push({severity:"error",code:"DOMAIN_VIOLATION",message:edge.predicate+" cannot originate from node type "+source.type+".",path:"subjectId"});
 if(!accepts(target.type,def.range))issues.push({severity:"error",code:"RANGE_VIOLATION",message:edge.predicate+" cannot target node type "+target.type+".",path:"objectId"});
 if(edge.subjectId===edge.objectId&&!def.selfRelationAllowed)issues.push({severity:"error",code:"SELF_RELATION",message:edge.predicate+" cannot relate a node to itself.",path:"edge"});
 return issues;
}
export function validateGraphSemantics(graph:VehicleGraph,options:SemanticValidationOptions={}):ValidationIssue[]{
 const edges=graph.allEdges(),issues:ValidationIssue[]=[];
 for(const edge of edges)issues.push(...validateEdgeSemantics(graph,edge));
 for(const edge of edges){const def=PREDICATE_DEFINITIONS[edge.predicate];if(!def)continue;
  if(def.inverse&&options.requireInverseEdges&&!edges.some(e=>e.subjectId===edge.objectId&&e.objectId===edge.subjectId&&e.predicate===def.inverse))issues.push({severity:"warning",code:"MISSING_INVERSE",message:edge.predicate+" expects inverse "+def.inverse+".",path:"edge"});
  if(def.symmetric&&options.requireSymmetricEdges&&!edges.some(e=>e.subjectId===edge.objectId&&e.objectId===edge.subjectId&&e.predicate===edge.predicate))issues.push({severity:"warning",code:"MISSING_SYMMETRIC_EDGE",message:edge.predicate+" is symmetric but its reverse edge is absent.",path:"edge"});
 }
 return issues;
}
export function validateSemanticPredicateDefinitions():ValidationIssue[]{return PREDICATES.flatMap(predicate=>PREDICATE_DEFINITIONS[predicate]?[]:[{severity:"error" as const,code:"MISSING_PREDICATE_DEFINITION",message:"Missing definition for "+predicate}]);}
