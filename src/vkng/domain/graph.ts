import { PREDICATES,type Predicate } from "./vkng.js";
export interface GraphNode{id:string;type:string;properties?:Record<string,unknown>;}
export interface GraphEdge{subjectId:string;predicate:Predicate;objectId:string;confidence?:number|null;source?:string;evidence?:string;validFrom?:string;validTo?:string;}
export class VehicleGraph{
private readonly nodes=new Map<string,GraphNode>(); private readonly edges:GraphEdge[]=[];
addNode(node:GraphNode){if(this.nodes.has(node.id))throw new Error("Duplicate node: "+node.id);this.nodes.set(node.id,node);}
addEdge(edge:GraphEdge){if(!PREDICATES.includes(edge.predicate))throw new Error("Unknown predicate: "+edge.predicate);if(!this.nodes.has(edge.subjectId)||!this.nodes.has(edge.objectId))throw new Error("Both graph endpoints must exist before adding an edge.");if(edge.confidence!=null&&(!Number.isFinite(edge.confidence)||edge.confidence<0||edge.confidence>1))throw new Error("Edge confidence must be between 0 and 1.");if(edge.validFrom&&edge.validTo&&new Date(edge.validTo)<new Date(edge.validFrom))throw new Error("validTo cannot precede validFrom.");this.edges.push(edge);}
allNodes(){return [...this.nodes.values()];} allEdges(){return [...this.edges];}
getNode(id:string){return this.nodes.get(id);}
neighbors(id:string,predicate?:Predicate){return this.edges.filter(e=>(e.subjectId===id||e.objectId===id)&&(!predicate||e.predicate===predicate));}
outgoing(id:string,predicate?:Predicate){return this.edges.filter(e=>e.subjectId===id&&(!predicate||e.predicate===predicate));}
incoming(id:string,predicate?:Predicate){return this.edges.filter(e=>e.objectId===id&&(!predicate||e.predicate===predicate));}
}