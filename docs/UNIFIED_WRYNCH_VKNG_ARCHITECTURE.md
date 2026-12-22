# Unified Wrynch + VKNG Architecture

**Status:** Proposed implementation baseline  
**Canonical application repository:** `wrynchdev/Wrynch-RC1`  
**Working branch:** `unified-wrynch-vkng`

## Product decision

Wrynch and VKNG are one product and one application. Wrynch is the user-facing automotive shop platform. VKNG is its embedded vehicle-intelligence domain engine. Users should not need a separate VKNG application, account, deployment, or workflow.

VKNG's domain model remains modular and internally well-bounded. This preserves the ability to evolve, test, version, and potentially license the intelligence layer without making it a separately operated product.

## Target architecture

- **One application shell:** shared navigation, responsive web/mobile experience, session, shop context, permissions, notifications, and settings.
- **Wrynch experience modules:** inspections (including Fast Lane), advisor/customer reports, component history, estimates, declined work, team/shop administration, and integrations.
- **VKNG domain modules:** vehicle identity/configuration, ontology, systems/components/positions, fitment, installed-part lifecycle, modifications, service/inspection events, diagnostics, measurements, evidence, provenance, confidence, and temporal validity.
- **Shared platform services:** persistence, storage, authorization, audit events, background jobs, AI orchestration, and integration adapters.
- **One deployment boundary:** the user-facing application and its internal intelligence services ship as one product. Internal module boundaries do not require a network hop.

## Domain ownership and boundaries

1. VKNG owns canonical vehicle and component semantics, configuration-aware relationships, fitment reasoning, and provenance rules.
2. Wrynch owns shop workflows, inspection templates, technician/advisor/customer experiences, estimates, approvals, and shop-specific policy.
3. Wrynch inspection records reference canonical VKNG vehicle/component identifiers. Avoid parallel component catalogs or duplicated semantic definitions.
4. Shop-specific observations and work history are events linked to canonical entities; they must not silently mutate ontology definitions.
5. AI can suggest mappings, findings, and assertions. Deterministic validation and authorized human review are required before consequential data is accepted.
6. Unknown fitment or missing evidence must remain unknown, never be treated as compatible.
7. Factory configuration, current installed state, and historical state must remain distinct and time-aware.

## Integration design

Use an in-process TypeScript package boundary (for example, `src/vkng/`) initially, not a separately deployed VKNG API. Expose explicit domain services such as:

- `resolveVehicleConfiguration`
- `getApplicableComponents`
- `resolveComponentIdentity`
- `evaluateFitment`
- `recordComponentEvent`
- `getComponentTimeline`
- `validateVehicleAssertion`

Keep UI components out of the VKNG domain package. Keep Supabase and HTTP concerns behind repository/adaptor interfaces so ontology and reasoning tests can run without infrastructure.

## Data and migration principles

- Inventory current Wrynch and VKNG schemas before changing tables.
- Map existing Wrynch component classes and positions to stable VKNG identifiers.
- Preserve all inspection, finding, measurement, photo, approval, declined-work, and customer-report history.
- Add explicit mapping/version metadata for records migrated from legacy identifiers.
- Backfill in reversible batches; verify counts and referential integrity before switching reads.
- Do not drop or rewrite legacy tables until reconciliation, backup, and rollback tests pass.
- Maintain shop isolation and row-level security. A canonical ontology may be shared, but tenant observations and business records remain tenant-scoped.
- Treat evidence, source, confidence, and effective time as first-class fields for high-impact vehicle assertions.

## UX direction

The Fast Lane inspection redesign remains the technician's primary path: mobile-first, large condition controls, persistent progress, rapid photo and voice-note capture, and minimal navigation. VKNG intelligence should appear as contextual assistance, not a required detour. Detailed component history, fitment, diagnostic context, and AI explanations should be available on demand.

Advisors should see a unified component timeline combining confirmed inspections, measurements, repairs, replacements, and relevant vehicle configuration changes. Customers continue to see only technician-confirmed, customer-safe report content.

## Delivery sequence

### Phase 0 — Inventory and safety baseline
- Inspect both repositories, current branches, schemas, ontology assets, tests, and deployment configuration.
- Identify reusable VKNG code/assets and duplicate or conflicting Wrynch concepts.
- Establish baseline typecheck, unit, database, and end-to-end results.
- Produce a source-to-target mapping and migration/rollback plan.

### Phase 1 — Embed VKNG domain core
- Port/adapt VKNG ontology and domain logic into the Wrynch repository under a clear module boundary.
- Preserve ontology source-of-truth assets and deterministic validation.
- Add unit tests for identity, configuration, component relationships, fitment, provenance, and temporal state.
- Remove runtime dependency on a separately deployed VKNG service from the unified app path.

### Phase 2 — Unify persistence and application services
- Introduce canonical identifiers and adapters for existing Wrynch records.
- Add migration-safe tables/columns and tenant-safe policies.
- Implement component event history and configuration-aware component resolution.
- Validate legacy records and dual-read/compare before cutover.

### Phase 3 — Unify user experience
- Integrate VKNG capabilities into Fast Lane, component history, advisor views, and reporting.
- Keep AI suggestions reviewable and non-blocking except where existing safety rules require review.
- Consolidate navigation, permissions, shop context, and settings.

### Phase 4 — Verification and release
- Run typecheck, unit tests, database/RLS tests, end-to-end tests, and production build.
- Test migration on a production-like copy, including rollback.
- Verify existing inspections and customer reports remain compatible.
- Deploy only after explicit release approval; do not run production migrations as part of development.

## Acceptance criteria

- A user signs in once and uses all Wrynch and VKNG capabilities inside one application.
- No separate VKNG app, account, or required external API call exists in the primary application flow.
- Wrynch inspections resolve against canonical VKNG component identities without losing historical records.
- Vehicle configuration and installed-part history are time-aware and evidence-backed.
- AI suggestions cannot silently create authoritative ontology or fitment facts.
- Existing Wrynch shop isolation, customer visibility rules, and inspection submission safeguards remain intact.
- Automated checks pass and migration/rollback evidence is documented before production release.

## Repository strategy

Use `Wrynch-RC1` as the canonical application because it contains the existing Wrynch product workflows, Supabase integration, tests, and deployment structure. Treat `VKNG` as the source repository for domain assets during extraction and reconciliation. Do not delete or archive either source repository until the unified implementation is verified and its history/assets are preserved.
