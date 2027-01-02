# Phase 2 — Unified Application Integration Boundary

Status: implementation review / design gate  
Branch: `unified-wrynch-vkng`  
Date: 2026-12-22

## Decision

Wrynch is the single technician, advisor, shop, and customer-facing application. VKNG remains an independent vehicle-intelligence service with its own canonical domain, data, and deployment lifecycle. Wrynch consumes VKNG through a server-to-server API; there is no separate VKNG user-facing application or second sign-in experience.

The Wrynch branch contains a source snapshot of selected VKNG TypeScript domain modules for adapter/contract work and tests. That snapshot is not the authoritative VKNG runtime and must not become a competing intelligence engine or persistence layer. Canonical vehicle intelligence and state remain owned by VKNG. Wrynch owns user experience, inspection records, authorization of its users, and the translation of authorized inspection context into API requests. The systems retain separate databases and release lifecycles.

## Existing runtime integration discovered

The current Wrynch server implementation already has a guarded server-to-server VKNG integration path (using VKNG's Supabase RPC surface as the current API transport):

1. The caller supplies an inspection ID and a Wrynch access token.
2. Wrynch loads the inspection through `get_inspection` as that user. The database enforces shop access.
3. Wrynch obtains the shop ID and inspection status through an authenticated RPC.
4. Only submitted/sent inspections are eligible.
5. The server reads VKNG credentials and the component crosswalk from server environment variables. No VKNG service credential is sent to the browser.
6. Wrynch projects finalized inspection results and technician-reviewed findings into observations.
7. The VKNG server adapter sends tenant-scoped RPC requests using the VKNG service credential.
8. VKNG's RPCs verify that the canonical vehicle is linked to the supplied tenant before writing observations or returning history.

The customer-report send path treats VKNG synchronization as best-effort: a VKNG outage does not block report delivery. A separate authenticated `/api/vkng-sync` endpoint supports retry.

## Security and data-integrity findings

- Wrynch derives tenant identity from an inspection the signed-in user can access; the client cannot choose a tenant ID for the sync route.
- Wrynch's VKNG service key is server-only.
- VKNG's Wrynch link and observation tables enable RLS and revoke direct access from `anon` and `authenticated`.
- VKNG integration RPCs revoke execute from `public`, `anon`, and `authenticated`, then grant execute to `service_role`.
- Vehicle resolution is tenant/Wrynch-vehicle scoped. VIN mismatch or ambiguous identity returns a conflict rather than silently rebinding.
- Observation writes require a vehicle link for the same tenant, a configured canonical component, and confirmed review status.
- History reads require a matching tenant/vehicle link and filter by tenant, vehicle, component, and confirmed status.
- The Wrynch integration is idempotent by tenant plus Wrynch observation ID.

These checks are useful safeguards, but they do not replace a full adversarial test of the deployed RPCs and policies.

## Important gap: ontology coverage is not yet activation-ready

The branch contains a candidate mapping seed for all 282 Wrynch ontology classes. It is explicitly non-authoritative and must not be used as a production mapping automatically. Wrynch's local copy of selected VKNG domain modules is a development/contract snapshot only; the live VKNG service remains authoritative.

VKNG's currently inspected component-catalog migration seeds only a small subset of the Wrynch ontology concepts. Therefore:

- Do not assume all 282 candidate classes exist in the VKNG canonical catalog.
- Do not generate production mappings by matching labels or numeric IDs.
- Keep unmapped classes unresolved and omit their observations from VKNG sync.
- Review component semantics, class identity, fluid-vs-component typing, and position rules before enabling each mapping.
- Version the approved crosswalk against the exact Wrynch ontology version and VKNG catalog version.
- Add a deployment-time validator that confirms every approved mapping resolves to exactly one canonical VKNG node.

## Phase 2 implementation sequence

1. **Canonical mapping registry** — replace the unversioned environment-only mapping with a reviewed, versioned registry. Keep secrets in environment variables; keep approved public ontology identifiers in source-controlled data.
2. **Catalog parity validator** — compare the approved Wrynch-to-VKNG crosswalk against the live VKNG catalog and fail closed for missing or duplicate targets.
3. **History read path** — expose component history through an authenticated Wrynch server route. Derive tenant and vehicle from a Wrynch-authorized inspection/vehicle context; never accept arbitrary tenant IDs from the browser.
4. **Review and evidence policy** — preserve technician confirmation as the authority gate. Keep AI proposals, rejected findings, and unconfirmed media out of customer-facing history.
5. **Fast Lane integration** — show only concise component-history context inline; put deeper provenance, diagnostic reasoning, fitment, and AI assistance behind an intentional expand/action so inspection speed is not reduced.
6. **Regression and isolation tests** — cover cross-tenant and cross-vehicle access, VIN conflict, missing mappings, duplicate sync, partial batch failure, history ordering, and report-send behavior during VKNG outage.

## Explicitly out of scope for this phase

- No VKNG SQL migration is copied into or applied to Wrynch.
- No Wrynch or VKNG production database is modified.
- No candidate mapping is activated.
- No service key is exposed to client code.
- No separate VKNG UI or login is introduced.
- No production deployment is performed.

## Verification still required

GitHub Actions has passed typecheck, the automated unit/integration test suite, database-rule checks, the production build, and the connected-app browser test on the current branch. The iOS workflow is still being verified. The seed validator, live RPC permission checks, VKNG RLS tests, and a staging sync rehearsal remain required before this branch can be marked ready to merge.

## Phase 2 implementation added to this branch

- Added `POST /api/vkng-history`. It authenticates the Wrynch caller, loads the inspection through the existing user-scoped RPC, derives the shop from that inspection, resolves the linked VKNG vehicle, and reads confirmed history for a configured component. The browser cannot submit a tenant ID or canonical vehicle UUID.
- Added support for a versioned `VKNG_COMPONENT_MAP_JSON` envelope. Only rows explicitly marked `approved` and matching the declared Wrynch ontology version become active. Duplicate class IDs/names, malformed rows, and version mismatches fail closed.
- Added `src/vkng/ontology/wrynch-component-mappings.v1.3.json` as the source-controlled registry baseline. It intentionally contains zero approved mappings until the target VKNG catalog has been verified.
- Added parser tests for approved-only activation, ontology-version matching, empty registries, and duplicate rejection.

The existing flat JSON mapping remains accepted for deployment compatibility. It should be migrated to the versioned envelope after the actual VKNG catalog has been audited. No mappings have been activated by this change.

The versioned registry also has an envelope-level activation gate: `status: review_required` returns an empty active map even if rows are present. The envelope must be explicitly marked `status: approved` before approved rows can be activated. The committed v1.3 registry remains `review_required` with no active mappings.
