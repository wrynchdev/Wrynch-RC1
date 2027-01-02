# Phase 1 — Embedded VKNG Domain Foundation

**Branch:** `unified-wrynch-vkng`  
**Status:** Initial source consolidation committed; runtime wiring and verification remain open.

## Implemented in this branch

A snapshot of VKNG's application-independent TypeScript domain modules has been copied into `src/vkng/domain/` for local contract/adapter work and isolated tests:

- Vocabulary and core state types
- Assertion, fitment, and vocabulary validation
- Graph and predicate schema
- Semantic graph validation
- Configuration condition evaluation
- Configuration-aware fitment engine
- Temporal vehicle state history
- Evidence and provenance
- Standards mappings
- Diagnostics
- Vision observation validation and grounding
- Part substitutions and replacement resolution
- Confidence propagation

The VKNG JSON-LD context and JSON Schema are preserved under `src/vkng/ontology/`. The original Wrynch adapter contract is preserved under `src/vkng/adapters/wrynch.ts`. `src/vkng/index.ts` provides a single internal domain entry point.

## Wrynch-specific adapters added

- `src/domain/adapters/vkng/component-map.ts`: versioned mapping from legacy Wrynch numeric ontology class IDs to stable VKNG component-class IDs. Vehicle position remains a separate attribute. Missing mappings return unresolved rather than guessing from labels.
- `src/domain/adapters/vkng/vehicle-state.ts`: projects a Wrynch vehicle record into a VKNG vehicle state using Wrynch's known current configuration. It deliberately does not fabricate factory configuration.
- `src/vkng/ontology/wrynch-component-seed.v1.3.json`: candidate seed containing all 282 Wrynch ontology classes, including 10 fluid classes, with proposed canonical identifiers. It is explicitly marked non-authoritative and is not activated for production writes.
- `scripts/validate-vkng-component-seed.mjs` and `npm run validate:vkng-seed`: verify the candidate seed stays synchronized with the current Wrynch ontology source.
- `src/domain/vkng-adapter.test.ts`: tests for mapping resolution, version mismatch, malformed keys, and mapping validation.
- `src/domain/vkng-vehicle-state.test.ts`: tests for vehicle projection and explicit omission of unknown factory state.
- `src/domain/vkng-tenant-adapter.test.ts`: tests that pending/rejected observations and cross-tenant or cross-vehicle records do not enter confirmed history.

## Deliberately not done

- No production database schema or migration was copied or applied.
- No existing Wrynch component IDs, inspection rows, photos, findings, or history were rewritten.
- No separate VKNG user-facing application or second login was introduced. The agreed architecture retains VKNG as an independent backend service/API.
- No UI route has been switched to use VKNG yet.
- No production deployment was triggered.

## Verification status

The 282-class candidate seed was cross-checked against Wrynch ontology v1.3.0: 282 source classes, 282 seed entries, 282 unique names, 282 unique proposed IDs, and no field mismatches. This check was performed against the repository source data; the committed validation script has not yet been run.

The repository's configured typecheck, unit tests, and production build have not yet been executed in a local build environment. The GitHub connector reported no Actions workflow runs for the latest branch commit. Therefore the TypeScript changes are not yet verified as compiling or passing tests.

## Next work

1. Run Wrynch typecheck, tests, and build against this branch.
2. Fix any module/compiler incompatibilities before wiring UI.
3. Review and approve the 282 candidate component-class mappings against the VKNG semantic catalog; do not activate candidate IDs by matching display labels alone.
4. Keep VKNG persistence and canonical domain authority in the independent VKNG service; expose required operations through its server-to-server API. Wrynch remains a thin authorized consumer.
5. Add tenant-safe API-backed component timeline queries that merge confirmed Wrynch inspection/repair events with VKNG state history.
6. Connect Fast Lane and advisor component history to the adapter, preserving Wrynch review gates.
7. Design and rehearse a reversible migration only after mapping coverage and RLS tests are complete.
