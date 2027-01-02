/**
 * Server-only adapter to VKNG's Supabase RPC boundary.
 * Never import this module into browser or iOS bundles.
 */
import type { VkngIntelligencePort, VkngObservation, VkngVehicleReference } from '../src/domain/vkngIntegration';

export interface VkngServerConfig {
  url: string;
  serviceKey: string;
  /** Wrynch ontology class name -> existing VKNG vkng_node.external_id for a component/part node. */
  componentMap: Record<string, string>;
}

type Fetcher = typeof fetch;

export function parseVkngComponentMap(raw: string | undefined): Record<string, string> {
  if (!raw?.trim()) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error('VKNG_COMPONENT_MAP_JSON must be valid JSON'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('VKNG_COMPONENT_MAP_JSON must be an object (mapping object or versioned registry)');
  }
  const record = parsed as Record<string, unknown>;
  // Versioned registry format is preferred. Only explicitly approved rows become active.
  if ('approvedMappings' in record || 'registryVersion' in record || 'wrynchOntologyVersion' in record) {
    if (typeof record.registryVersion !== 'string' || !record.registryVersion.trim()
      || typeof record.wrynchOntologyVersion !== 'string' || !record.wrynchOntologyVersion.trim()
      || !Array.isArray(record.approvedMappings)) {
      throw new Error('Versioned VKNG registry requires registryVersion, wrynchOntologyVersion, and approvedMappings');
    }
    if (record.status !== 'approved' && record.status !== 'review_required') {
      throw new Error('Versioned VKNG registry status must be approved or review_required');
    }
    if (record.status === 'review_required') return {};
    const out: Record<string, string> = {};
    const seenIds = new Set<number>();
    const seenNames = new Set<string>();
    for (const item of record.approvedMappings) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Each approved VKNG mapping must be an object');
      }
      const mapping = item as Record<string, unknown>;
      if (mapping.status !== 'approved' || mapping.wrynchOntologyVersion !== record.wrynchOntologyVersion
        || !Number.isInteger(mapping.wrynchClassId) || (mapping.wrynchClassId as number) < 0
        || typeof mapping.wrynchClassName !== 'string' || !mapping.wrynchClassName.trim()
        || typeof mapping.canonicalComponentId !== 'string' || !mapping.canonicalComponentId.trim()) {
        throw new Error('Approved VKNG mappings must match the registry ontology version and contain valid class and canonical IDs');
      }
      const className = mapping.wrynchClassName.trim();
      const classId = mapping.wrynchClassId as number;
      if (seenIds.has(classId) || seenNames.has(className)) throw new Error('VKNG registry contains duplicate Wrynch class IDs or names');
      seenIds.add(classId);
      seenNames.add(className);
      out[className] = mapping.canonicalComponentId.trim();
    }
    return out;
  }
  // Backward compatibility for the existing deployment environment shape.
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!key.trim() || typeof value !== 'string' || !value.trim()) {
      throw new Error('VKNG component mappings must contain non-empty string keys and values');
    }
    out[key] = value.trim();
  }
  return out;
}

export function createVkngServerAdapter(config: VkngServerConfig, fetcher: Fetcher = fetch): VkngIntelligencePort {
  const base = config.url.trim().replace(/\/+$/, '').replace(/\/(rest|auth)\/v1$/, '');
  const key = config.serviceKey.trim();
  if (!/^https:\/\//i.test(base)) throw new Error('VKNG_SUPABASE_URL must be an HTTPS URL');
  if (!key) throw new Error('VKNG_SUPABASE_SERVICE_ROLE_KEY is required');

  // Safe configuration fingerprint for diagnosing Production URL/key mismatches.
  // Never retain, log, or derive any output from the credential contents beyond its format.
  let urlHost = 'invalid';
  let projectRef: string | null = null;
  let isSupabaseHost = false;
  try {
    const parsed = new URL(base);
    urlHost = parsed.hostname;
    isSupabaseHost = parsed.protocol === 'https:' && parsed.hostname.endsWith('.supabase.co');
    if (isSupabaseHost) projectRef = parsed.hostname.slice(0, -'.supabase.co'.length);
  } catch { /* URL validation below reports malformed input through the normal request path. */ }
  const credentialFormat = key.startsWith('sb_secret_') ? 'sb_secret'
    : key.startsWith('sb_publishable_') ? 'sb_publishable'
    : key.startsWith('sb_') ? 'other_sb_key'
    : key.split('.').length === 3 ? 'legacy_jwt'
    : 'unknown';

  async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await fetcher(`${base}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: key,
          ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }),
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new Error('Could not reach VKNG. Check the VKNG Supabase URL and network settings.');
    }
    const body = await response.text();
    if (!response.ok) {
      // Don't return response bodies: database errors may expose schema or data.
      if (response.status === 401 || response.status === 403) {
        const requestId = response.headers.get('sb-request-id') ?? response.headers.get('x-request-id');
        // Safe metadata only: never log credentials, request arguments, or the response body.
        console.error('VKNG RPC authorization failure', {
          rpc: name,
          status: response.status,
          requestId,
          urlHost,
          projectRef,
          isSupabaseHost,
          credentialFormat,
          authorizationMode: key.startsWith('sb_') ? 'apikey_only' : 'apikey_and_bearer',
        });
        throw new Error(`VKNG RPC ${name} returned HTTP ${response.status}; server credentials or RPC execute permission were rejected.`);
      }
      if (response.status === 404) throw new Error(`VKNG RPC ${name} is missing. Apply VKNG migration 0003_wrynch_integration.sql.`);
      throw new Error(`VKNG RPC ${name} failed with HTTP ${response.status}.`);
    }
    try { return (body ? JSON.parse(body) : null) as T; } catch {
      throw new Error(`VKNG RPC ${name} returned invalid JSON.`);
    }
  }

  async function recordObservations(inputs: VkngObservation[]): Promise<{ ids: string[] }> {
    if (!inputs.length) return { ids: [] };
    const tenantId = inputs[0].tenantId;
    if (inputs.some((item) => item.tenantId !== tenantId)) {
      throw new Error('A VKNG observation batch cannot cross tenant boundaries.');
    }
    if (inputs.some((item) => !Object.values(config.componentMap).includes(item.component.canonicalComponentId))) {
      throw new Error('Observation component is not present in the configured VKNG component map.');
    }
    const result = await rpc<{ observationIds: string[] }>('vkng_record_wrynch_observations', {
      p_tenant_id: tenantId,
      p_observations: inputs,
    });
    if (!Array.isArray(result.observationIds) || result.observationIds.length !== inputs.length) {
      throw new Error('VKNG returned an incomplete observation batch result.');
    }
    return { ids: result.observationIds };
  }
  return {
    async resolveVehicle(input: VkngVehicleReference) {
      return rpc<{ canonicalVehicleId: string | null; resolution: 'resolved' | 'insufficient_evidence' | 'conflicted' }>('vkng_resolve_wrynch_vehicle', {
        p_tenant_id: input.tenantId,
        p_wrynch_vehicle_id: input.wrynchVehicleId,
        p_vin: input.vin,
        p_year: input.year,
        p_make: input.make,
        p_model: input.model,
        p_trim: input.trim,
      });
    },
    async recordObservation(input: VkngObservation) {
      const saved = await recordObservations([input]);
      return { id: saved.ids[0] };
    },
    async recordObservations(inputs: VkngObservation[]) {
      return recordObservations(inputs);
    },
    async getComponentHistory(input) {
      if (!Object.values(config.componentMap).includes(input.canonicalComponentId)) return [];
      return rpc('vkng_get_wrynch_component_history', {
        p_tenant_id: input.tenantId,
        p_vehicle_id: input.vehicleId,
        p_component_external_id: input.canonicalComponentId,
      });
    },
  };
}
