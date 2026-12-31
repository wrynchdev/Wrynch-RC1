# Phase 0 — Wrynch / VKNG Codebase Audit

**Date:** 2026-12-22  
**Scope:** Repository-level source inspection of `wrynchdev/Wrynch-RC1` and `wrynchdev/VKNG`.  
**Working branch:** `unified-wrynch-vkng` in Wrynch-RC1.  
**Status:** Static inspection only. No repository build, test suite, database migration, or production deployment was executed during this audit.

## Executive finding

The repositories contain complementary foundations. Wrynch-RC1 is the mature user-facing application and should remain the canonical application repository. VKNG contains a useful application-independent TypeScript domain package and ontology assets. **Architecture decision (supersedes the initial recommendation in this audit):** Wrynch and VKNG remain separate deployable systems. Wrynch is the single user-facing application; VKNG remains the independent vehicle-intelligence service and data authority, consumed through a server-to-server API. The TypeScript domain snapshot copied into Wrynch is not a second authoritative VKNG runtime and must not become a competing source of truth.

Do not rebuild Wrynch's existing inspection workflows from scratch. Do not merge the two Supabase schemas blindly. Do not delete or archive either source repository during consolidation.

## Verified Wrynch foundation

The Wrynch README and source inspected show:

- React 19 application, TypeScript, server routes, Supabase-backed persistence, and Vercel deployment.
- Shop/tenant isolation enforced through Supabase row-level security and database functions.
- Canonical component-oriented inspections, with component history, measurements, findings, media links, estimates, declined-work follow-up, customer reports, team roles, templates, and rating rules.
- AI findings and photo placements remain pending until technician review; customer reports expose only confirmed/customer-safe content.
- Existing iOS technician app and domain bridge.
- Existing tests for domain/server behavior, database permissions/rules, and end-to-end workflows.
- Known product gaps documented in README: additional shop-system integrations, payments, scheduling, push notifications, offline capture, multi-location reporting, and changing an inspection template after it starts.

Important compatibility surfaces:
- Wrynch `OntologyClass.id` is numeric.
- A Wrynch component key is `${classId}@${position ?? ''}`.
- Wrynch's current `VehicleConfig` is a fixed set of typed attributes and booleans.
- Inspection history, findings, measurements, media, customer approvals, and declined work are already first-class application records.

## Verified VKNG foundation

The VKNG package contains:

- A TypeScript domain entry point and modules for vocabulary, validation, graph semantics, configuration conditions, fitment, state history, provenance/evidence, diagnostics, vision grounding, substitutions, confidence propagation, standards mappings, and ontology synchronization.
- JSON-LD ontology context and JSON Schema vocabulary.
- SQL foundation migrations for graph nodes/relationships, fitment rules, configuration states, installed parts, evidence, and provenance.
- A Wrynch adapter contract defining vehicle/component references, evidence references, tenant-scoped observations, reasoning results, and a filter for confirmed observations.
- Unit tests, including fitment tests for configuration matching, incompatibility precedence, modification requirements, evidence confidence caps, and conservative handling of unsupported high-impact claims.

VKNG's adapter is currently a contract and validation/filtering layer; it is not evidence of a completed concrete Wrynch persistence adapter or production integration.

## Critical integration design

### Canonical identifiers

Introduce an explicit crosswalk instead of replacing existing Wrynch IDs in place:

- Wrynch legacy component key: `classId@position`.
- VKNG canonical component identifier: stable string/UUID identity.
- Crosswalk key should include ontology namespace/version and Wrynch class ID; position remains a separate normalized attribute.
- Preserve old identifiers on historical records. Resolve them through the crosswalk at read/write boundaries.
- Never assume that equal labels imply semantic identity.

### Vehicle configuration

Map Wrynch's typed `VehicleConfig` into a versioned VKNG vehicle configuration snapshot. Preserve the VIN-decoded/factory baseline separately from current installed components and modifications. Do not infer unknown configuration attributes from year/make/model alone.

### Evidence and review

Map Wrynch's technician-confirmed inspection records, photos, measurements, DTCs, repair records, and observations into VKNG evidence references. Keep media binaries in Wrynch storage. Pending AI suggestions must not become authoritative VKNG graph assertions. Tenant identifiers and evidence access controls must be retained end-to-end.

### Persistence and tenant security

The VKNG SQL migrations describe an application-independent schema and must not be applied as-is to Wrynch production. First inspect all statements, grants, policies, indexes, foreign keys, and tenant-boundary assumptions. Decide which VKNG tables are truly needed, whether they should be tenant-scoped or global reference data, and how RLS applies. Use Wrynch's existing server/database write boundary rather than introducing direct client writes.

## Risks and issues to resolve before runtime integration

1. **Identifier mismatch:** numeric Wrynch class IDs and composite component keys do not equal VKNG graph IDs. A versioned crosswalk is mandatory.
2. **Configuration mismatch:** Wrynch uses a fixed `VehicleConfig`; VKNG distinguishes factory/current/historical state. An explicit adapter and migration strategy are needed.
3. **Duplicate component semantics:** Wrynch already has an ontology workbook/JSON catalog. VKNG's ontology must be reconciled with it, not layered on as a competing catalog.
4. **Ontology source version drift to verify:** Wrynch README describes workbook v1.3, while its package script names a v1.2 workbook path. Confirm the actual authoritative workbook and generated JSON/SQL before migration.
5. **Tenant boundary:** VKNG's schema is described as application-independent. Confirm that every tenant observation, evidence reference, provenance record, and history query cannot cross shop boundaries.
6. **Temporal integrity:** VKNG state events and Wrynch inspection history have different shapes. Test ordering, replacement, backdated events, same-time conflicts, and as-of history.
7. **Evidence lifecycle:** confirm evidence references, content hashes, source identity, validity windows, and retention/deletion behavior before storing production assertions.
8. **Adapter completion:** implement a concrete adapter over Wrynch's existing server/database layer; do not treat the interface as a working integration.
9. **Validation gaps to test:** VKNG's assertion interval check compares parsed dates but does not separately reject invalid date strings; state-event validation should be tested for malformed event kinds, replacement semantics, and deterministic same-time ordering; fitment and diagnostic edge cases need dedicated adversarial tests.
10. **Build compatibility:** VKNG compiles with its own strict NodeNext TypeScript configuration. Wrynch uses a different build/test setup. Confirm import extensions, target/module compatibility, and browser/server boundaries before copying source.

## Recommended implementation layout

Keep VKNG domain logic isolated under `src/vkng/` (or an equivalent internal package boundary) with no React, Supabase, or Wrynch UI imports. Wrynch-specific adapters live under `src/domain/adapters/vkng/` or a clearly named integration module and own ID mapping, tenant context, persistence, and conversion between inspection events and VKNG events.

Suggested boundaries:

- `src/vkng/domain/`: pure vocabulary, graph, fitment, validation, provenance, diagnostics, vision, substitutions, temporal state.
- `src/vkng/ontology/`: canonical ontology artifacts and generated assets, with one declared source of truth.
- `src/domain/adapters/vkng/`: Wrynch-to-VKNG ID/configuration/evidence mappings.
- `server/`: authorized orchestration and database operations.
- `src/ui/`: Wrynch screens only; call application services rather than importing persistence or ontology internals.

## Implementation order

1. Capture a clean baseline of Wrynch typecheck, unit tests, database tests, E2E tests, and production build.
2. Capture VKNG typecheck, unit tests, ontology linter, and SQL migration tests.
3. Reconcile ontology workbooks, generated JSON, VKNG JSON-LD/schema, and SQL vocabulary.
4. Define and test identifier/configuration/evidence adapters using fixtures from existing Wrynch inspections.
5. Embed pure VKNG domain modules and run both suites.
6. Design tenant-safe persistence and reversible data migrations; test on a database copy.
7. Integrate Fast Lane and component history using confirmed events first; expose diagnostic/fitment/vision intelligence progressively.
8. Run migration rehearsal, RLS tests, data reconciliation, E2E regression, and release checklist.
9. Deploy only after explicit release approval.

## Acceptance gates

- Existing Wrynch inspection and customer-report behavior remains unchanged unless a deliberate approved improvement is documented.
- No historical record is discarded or silently remapped.
- Canonical component identity is stable, versioned, and traceable to legacy IDs.
- Factory configuration, current configuration, and historical state are distinct.
- AI suggestions remain provisional until reviewed under Wrynch's existing rules.
- No cross-tenant access is possible through graph, history, evidence, or reasoning queries.
- Both codebases' automated checks pass before the legacy VKNG runtime/schema is retired.
- No production migration or deployment occurs without explicit approval.

## Audit limitations

This report is based on source files fetched from the two repositories. It is not a full local clone, execution, penetration test, schema-wide policy review, or production data audit. All listed runtime and security assumptions require verification in the repositories and a non-production environment.
