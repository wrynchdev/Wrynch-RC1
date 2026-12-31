# Architecture Decision — Wrynch and VKNG

**Status:** Accepted  
**Date:** 2026-12-31  
**Applies to:** Wrynch-RC1 and VKNG

## Decision

Wrynch and VKNG are separate deployable systems with separate repositories, databases, credentials, and release lifecycles.

- **Wrynch** is the single user-facing product: technician inspections, shop/advisor workflows, customer reports, media capture, review/approval, and user/tenant authorization.
- **VKNG** is the independent vehicle-intelligence service: canonical vehicle/component ontology, vehicle identity, installed-component state, fitment and compatibility intelligence, provenance, and cross-inspection intelligence.
- **Integration** is server-to-server. Wrynch calls VKNG through its API using server-held credentials. The browser and iOS app never receive VKNG service credentials or canonical tenant-scoped identifiers they do not need.
- **User experience** remains unified inside Wrynch. There is no separate VKNG end-user UI or second login requirement.

## Source-of-truth boundaries

| Concern | Authority |
|---|---|
| User identity, shop membership, inspection authorization | Wrynch |
| Inspection records, technician findings, media, customer approvals | Wrynch |
| Canonical vehicle identity and VKNG vehicle/component graph | VKNG |
| Canonical component catalog and ontology version | VKNG |
| Cross-inspection vehicle intelligence and component state | VKNG |
| Wrynch-to-VKNG legacy identifier crosswalk | Wrynch integration configuration, versioned and reviewed |
| Whether an inspection finding is confirmed and eligible to sync | Wrynch review state |
| Whether a synced assertion is accepted and represented in VKNG | VKNG API and persistence rules |

## Request flow

1. A Wrynch user performs an action in the Wrynch application.
2. Wrynch authenticates the user and authorizes access to the requested inspection/vehicle.
3. Wrynch derives the tenant and vehicle context from authorized server-side records. It does not trust client-supplied tenant IDs or VKNG canonical IDs.
4. Wrynch filters to eligible, technician-confirmed observations and maps only explicitly approved component identifiers.
5. Wrynch sends the minimal required payload to VKNG over the server-to-server API.
6. VKNG validates tenant-to-vehicle linkage, component identity, evidence/review requirements, and idempotency before accepting a write.
7. History reads are authorized and scoped by VKNG to the same tenant, canonical vehicle, and canonical component.
8. Wrynch renders concise results in its existing workflow. VKNG failures must not silently corrupt Wrynch records or block unrelated inspection/report actions.

## Rules

- Do not merge the Wrynch and VKNG databases or schemas.
- Do not copy VKNG production migrations into Wrynch or apply them without a separate reviewed migration plan.
- Do not expose VKNG service keys to browser or native clients.
- Do not infer canonical identity from matching display labels.
- Do not activate candidate component mappings until each mapping is checked against the live VKNG catalog and ontology version.
- Do not send pending AI suggestions, rejected findings, or unconfirmed evidence as authoritative observations.
- Preserve Wrynch historical identifiers and resolve them through a versioned crosswalk.
- Keep the local `src/vkng/domain/` copy in Wrynch limited to adapter/contract development and tests. It is a source snapshot, not the authoritative deployed VKNG runtime. Avoid adding duplicate persistence or a second intelligence execution path there.
- Keep VKNG independently buildable, testable, deployable, and operable without Wrynch.

## Current implementation notes

- Wrynch's current server adapter uses VKNG's Supabase RPC surface as the server-to-server API transport.
- Wrynch's `/api/vkng-sync` and `/api/vkng-history` routes are server-side orchestration points.
- The component mapping registry is deliberately `review_required` with zero approved mappings until canonical catalog verification is complete.
- History UI is collapsed by default and loads only on technician request.
- Current branch CI has passed typecheck, automated tests, database-rule checks, production build, and connected-app browser test on the preceding code commit. The documentation-only commits are undergoing a fresh CI run.
- Live RPC permission checks, VKNG tenant/RLS adversarial tests, staging sync rehearsal, and final iOS workflow verification remain release gates.

## Release boundaries

- Routine development and tests continue on `unified-wrynch-vkng`.
- PR #56 remains a draft until the release gates are satisfied.
- No merge to `main`, production deployment, production database migration, or activation of unverified mappings without explicit approval.
