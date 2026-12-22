import type { CompKey } from "../../types.js";

export interface WrynchVkngClassMapping {
  /** Version of the Wrynch component ontology used when this mapping was approved. */
  wrynchOntologyVersion: string;
  wrynchClassId: number;
  wrynchClassName: string;
  /** Stable VKNG ontology identifier for the component class, not a vehicle instance. */
  canonicalComponentId: string;
}

export interface CanonicalComponentReference {
  canonicalComponentId: string;
  /** Vehicle position remains an instance attribute, not part of the class identity. */
  position: string | null;
  legacyCompKey: CompKey;
  wrynchClassId: number;
  wrynchOntologyVersion: string;
}

export function legacyComponentKey(classId: number, position: string | null): CompKey {
  if (!Number.isInteger(classId) || classId < 0) throw new Error("Wrynch class id must be a non-negative integer.");
  return `${classId}@${position ?? ""}`;
}

export function validateClassMappings(mappings: WrynchVkngClassMapping[]): string[] {
  const issues: string[] = [];
  const ids = new Set<number>();
  const canonicalBySource = new Set<string>();
  for (const mapping of mappings) {
    if (!mapping.wrynchOntologyVersion.trim()) issues.push("Mapping is missing its Wrynch ontology version.");
    if (!Number.isInteger(mapping.wrynchClassId) || mapping.wrynchClassId < 0) {
      issues.push(`Invalid Wrynch class id: ${mapping.wrynchClassId}.`);
    }
    if (!mapping.wrynchClassName.trim()) issues.push(`Class ${mapping.wrynchClassId} is missing its name.`);
    if (!mapping.canonicalComponentId.trim()) issues.push(`Class ${mapping.wrynchClassId} is missing its canonical VKNG identifier.`);
    if (ids.has(mapping.wrynchClassId)) issues.push(`Duplicate Wrynch class mapping: ${mapping.wrynchClassId}.`);
    ids.add(mapping.wrynchClassId);
    const sourceKey = `${mapping.wrynchOntologyVersion}:${mapping.wrynchClassId}`;
    if (canonicalBySource.has(sourceKey)) issues.push(`Duplicate ontology mapping key: ${sourceKey}.`);
    canonicalBySource.add(sourceKey);
  }
  return issues;
}

/**
 * Translate a legacy Wrynch component key without changing the source record.
 * A missing mapping stays unresolved; labels and numeric IDs are never guessed.
 */
export function resolveCanonicalComponent(
  compKey: CompKey,
  mappings: WrynchVkngClassMapping[],
  activeOntologyVersion: string
): CanonicalComponentReference | null {
  const separator = compKey.indexOf("@");
  if (separator < 1) throw new Error(`Invalid Wrynch component key: ${compKey}.`);
  const classId = Number(compKey.slice(0, separator));
  if (!Number.isInteger(classId) || classId < 0) throw new Error(`Invalid Wrynch component class id: ${compKey}.`);
  const rawPosition = compKey.slice(separator + 1);
  const mapping = mappings.find(item =>
    item.wrynchOntologyVersion === activeOntologyVersion && item.wrynchClassId === classId
  );
  if (!mapping) return null;
  return {
    canonicalComponentId: mapping.canonicalComponentId,
    position: rawPosition || null,
    legacyCompKey: compKey,
    wrynchClassId: classId,
    wrynchOntologyVersion: activeOntologyVersion
  };
}
