import type { NodeType } from "./vkng.js";
export type MappingRelation = "equivalent"|"broader"|"narrower"|"related";
export interface StandardsMapping { vkng:string; external:string; mapping:MappingRelation; standard:string; version:string; confidence:number; notes?:string; }
export function validateMapping(m:StandardsMapping):string[] {
 const e:string[]=[];
 if(!m.vkng.trim())e.push("MISSING_VKNG_TERM");
 if(!m.external.trim())e.push("MISSING_EXTERNAL_IDENTIFIER");
 if(!["equivalent","broader","narrower","related"].includes(m.mapping))e.push("UNKNOWN_MAPPING_RELATION");
 if(!m.standard.trim())e.push("MISSING_STANDARD");
 if(!Number.isFinite(m.confidence)||m.confidence<0||m.confidence>1)e.push("INVALID_MAPPING_CONFIDENCE");
 return e;
}
export function mappingCanAssertIdentity(m:StandardsMapping):boolean {
 return m.mapping==="equivalent" && m.confidence>=.95;
}
export function externalMappingsFor(mappings:StandardsMapping[], vkng:string):StandardsMapping[] {
 return mappings.filter(m=>m.vkng===vkng);
}
