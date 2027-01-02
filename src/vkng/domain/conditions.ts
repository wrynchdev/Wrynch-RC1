import type { VehicleState } from "./vkng.js";
export type Condition={kind:"attribute";path:string;operator:"eq"|"neq"|"in"|"not_in"|"gte"|"lte";value:unknown}|{kind:"part_installed"|"part_absent";partId:string}|{kind:"modification_present"|"modification_absent";modificationId:string}|{kind:"all"|"any";conditions:Condition[]};
export interface ConditionResult{matched:boolean;condition:Condition;reason:string;}
function getPath(root:Record<string,unknown>,path:string):unknown{return path.split(".").reduce<unknown>((v,k)=>v&&typeof v==="object"&&k in v?(v as Record<string,unknown>)[k]:undefined,root);}
function value(state:VehicleState,path:string){if(path.startsWith("current."))return getPath(state.current??{},path.slice(8));if(path.startsWith("factory."))return getPath(state.factory??{},path.slice(8));return getPath(state.current??{},path);}
function hasPart(state:VehicleState,id:string){return(state.installedParts??[]).some(p=>p.id===id||p.partId===id);}
function hasMod(state:VehicleState,id:string){return(state.modifications??[]).some(m=>m.id===id||m.modificationId===id);}
export function evaluateCondition(state:VehicleState,c:Condition):ConditionResult{
 switch(c.kind){
 case"part_installed":{const m=hasPart(state,c.partId);return{matched:m,condition:c,reason:m?"Required part is installed.":"Required part is not installed."};}
 case"part_absent":{const m=!hasPart(state,c.partId);return{matched:m,condition:c,reason:m?"Excluded part is absent.":"Excluded part is installed."};}
 case"modification_present":{const m=hasMod(state,c.modificationId);return{matched:m,condition:c,reason:m?"Required modification is present.":"Required modification is absent."};}
 case"modification_absent":{const m=!hasMod(state,c.modificationId);return{matched:m,condition:c,reason:m?"Excluded modification is absent.":"Excluded modification is present."};}
 case"all":{const r=c.conditions.map(x=>evaluateCondition(state,x));return{matched:r.every(x=>x.matched),condition:c,reason:r.map(x=>x.reason).join(" ")};}
 case"any":{const r=c.conditions.map(x=>evaluateCondition(state,x));return{matched:r.some(x=>x.matched),condition:c,reason:r.map(x=>x.reason).join(" ")};}
 case"attribute":{const a=value(state,c.path),e=c.value;let m=false;switch(c.operator){case"eq":m=a===e;break;case"neq":m=a!==e;break;case"in":m=Array.isArray(e)&&e.includes(a);break;case"not_in":m=Array.isArray(e)&&!e.includes(a);break;case"gte":m=typeof a==="number"&&typeof e==="number"&&a>=e;break;case"lte":m=typeof a==="number"&&typeof e==="number"&&a<=e;break;}return{matched:m,condition:c,reason:m?"Attribute condition matched.":"Attribute condition did not match."};}
 }}
