import type { VehicleState } from "./vkng.js";

export type StateEventKind = "install"|"remove"|"modify"|"observe"|"replace";

export interface VehicleStateEvent {
  id:string;
  vehicleId:string;
  kind:StateEventKind;
  subjectId:string;
  relatedId?:string;
  effectiveAt:string;
  recordedAt?:string;
  source?:string;
  evidence?:string;
  properties?:Record<string,unknown>;
}

export interface StateSnapshot {
  vehicleId:string;
  asOf:string;
  installedParts:string[];
  modifications:string[];
  observations:string[];
  activeEvents:string[];
}

function time(event:VehicleStateEvent){return new Date(event.effectiveAt).getTime();}

function validEvent(event:VehicleStateEvent){
  if(!event.id||!event.vehicleId||!event.subjectId) return false;
  return Number.isFinite(time(event));
}

export function validateStateEvents(events:VehicleStateEvent[]):string[]{
  const issues:string[]=[];
  const seen=new Set<string>();
  const sameTimeActions=new Map<string,Set<StateEventKind>>();

  for(const e of events){
    if(!validEvent(e)) issues.push("Invalid state event: "+(e.id||"<missing id>"));
    if(seen.has(e.id)) issues.push("Duplicate state event: "+e.id);
    seen.add(e.id);

    if(validEvent(e)){
      const key=e.vehicleId+"|"+e.subjectId+"|"+e.effectiveAt;
      const actions=sameTimeActions.get(key) ?? new Set<StateEventKind>();
      actions.add(e.kind);
      sameTimeActions.set(key,actions);
    }
  }

  for(const [key,actions] of sameTimeActions){
    if(actions.has("install") && actions.has("remove")){
      issues.push("Conflicting install/remove events at the same effective time: "+key);
    }
  }

  return issues;
}

export function buildStateSnapshot(vehicleId:string,events:VehicleStateEvent[],asOf:string):StateSnapshot{
  const cutoff=new Date(asOf).getTime();
  if(!Number.isFinite(cutoff)) throw new Error("Invalid snapshot timestamp.");
  const relevant=events.filter(e=>e.vehicleId===vehicleId&&time(e)<=cutoff&&validEvent(e)).sort((a,b)=>time(a)-time(b)||a.id.localeCompare(b.id));
  const installed=new Set<string>(),mods=new Set<string>(),observations=new Set<string>(),activeEvents:string[]=[];
  for(const e of relevant){
    activeEvents.push(e.id);
    if(e.kind==="install") installed.add(e.subjectId);
    if(e.kind==="remove") installed.delete(e.subjectId);
    if(e.kind==="modify") mods.add(e.subjectId);
    if(e.kind==="observe") observations.add(e.subjectId);
    if(e.kind==="replace"){installed.delete(e.subjectId);if(e.relatedId)installed.add(e.relatedId);}
  }
  return {vehicleId,asOf,installedParts:[...installed].sort(),modifications:[...mods].sort(),observations:[...observations].sort(),activeEvents};
}

export function applyStateSnapshot(state:VehicleState,snapshot:StateSnapshot):VehicleState{
  if(state.vehicleId!==snapshot.vehicleId) throw new Error("Snapshot vehicle does not match vehicle state.");
  return {...state,installedParts:snapshot.installedParts.map(id=>({id})),modifications:snapshot.modifications.map(id=>({id}))};
}
