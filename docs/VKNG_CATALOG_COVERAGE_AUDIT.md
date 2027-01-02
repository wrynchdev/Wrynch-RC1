# VKNG catalog coverage audit for Wrynch ontology v1.3.0

**Date:** 2026-12-31  
**Wrynch branch:** `unified-wrynch-vkng`  
**VKNG source reviewed:** `wrynchdev/VKNG`, `main`  
**Scope:** Repository migration definitions only. This does not prove that any migration has been applied to the connected VKNG database.

## Result

The Wrynch candidate seed contains 282 classes. Across the checked-in VKNG migrations 0001–0005, migration 0005 is the only one that inserts component catalog entries. It declares seven Wrynch-related canonical component nodes:

| Wrynch class name | VKNG `external_id` in migration 0005 | VKNG node type in migration |
|---|---|---|
| `vehicle_exterior` | `vehicle_exterior` | `component` |
| `vin_label` | `vin_label` | `component` |
| `tire_placard` | `tire_placard` | `component` |
| `engine_oil` | `engine_oil` | `component` |
| `engine_coolant` | `engine_coolant` | `component` |
| `brake_fluid` | `brake_fluid` | `component` |
| `automatic_transmission_fluid` | `automatic_transmission_fluid` | `component` |

Repository-defined coverage is therefore **7 of 282 candidate classes**. The other **275 classes have no corresponding component insert in the reviewed migration set**. This is source-repository evidence, not a live database catalog query. On 2026-12-31, the connected Supabase projects named `VKNG` and `Wrynch-RC1` both reported status `INACTIVE`, so the live VKNG catalog and migration history could not be queried. They were not resumed or modified.

## Integration implications

1. The Wrynch registry must remain `review_required` with zero active mappings. Do not enable the 7 entries automatically: existence in a migration is not semantic approval or proof of deployment.
2. The candidate seed's `proposedCanonicalId` values are ontology URI proposals. The current VKNG integration RPC resolves `p_component_external_id` against `vkng_node.external_id`. Those are different identifier forms. The adapter mapping must use the exact deployed `external_id`, not the proposed URI, unless the VKNG catalog and RPC contract are deliberately changed together.
3. The candidate seed proposes the four fluid classes as VKNG node type `fluid`. Migration 0005 currently inserts those same concepts as node type `component`. The observation-write RPC currently resolves only node types `component` and `part`. This type mismatch needs an explicit domain/API decision before any fluid mapping is approved.
4. The other 275 candidate classes must not be treated as present merely because their proposed URI can be constructed from a Wrynch class name.
5. A live catalog export or read-only query from the target VKNG database is still required to confirm deployment state, uniqueness, node types, and exact external IDs.

## Required next steps

- Obtain a read-only catalog snapshot from the target VKNG database and record its migration/version state.
- Reconcile each Wrynch class semantically against an existing canonical node or an explicitly approved new VKNG catalog concept.
- Decide whether fluids should be represented as `fluid` nodes or inspection-addressable `component` nodes; update the VKNG RPC contract and tests if necessary.
- Define a single canonical identifier contract between registry, Wrynch server adapter, and VKNG RPC.
- Add a catalog parity validator that compares approved registry rows to the live/deployed catalog snapshot and fails closed on missing, duplicate, or wrong-type targets.
- Approve mappings in small reviewed batches. Never bulk-approve by label or slug equality.

## Sources reviewed

- `wrynchdev/VKNG/supabase/migrations/0001_vkng_core.sql`
- `wrynchdev/VKNG/supabase/migrations/0002_foundation_hardening.sql`
- `wrynchdev/VKNG/supabase/migrations/0003_wrynch_integration.sql`
- `wrynchdev/VKNG/supabase/migrations/0004_wrynch_vin_vehicle_registration.sql`
- `wrynchdev/VKNG/supabase/migrations/0005_wrynch_component_catalog_coverage.sql`
- `wrynchdev/Wrynch-RC1/src/vkng/ontology/wrynch-component-seed.v1.3.json`
- `wrynchdev/Wrynch-RC1/src/vkng/ontology/wrynch-component-mappings.v1.3.json`
- `wrynchdev/Wrynch-RC1/server/vkngAdapter.ts`


## Live VKNG verification addendum — 2027-01-01

The VKNG Supabase project was restored with explicit user approval and reached `ACTIVE_HEALTHY`. The following checks were read-only; no rows, schema, functions, migrations, or mapping statuses were changed.

### Live database state

- Applied migration history includes `20261130072343 / wrynch_component_catalog_coverage` (migration 0005).
- `public.vkng_node` contains 640 rows: 275 `component`, 363 `observation`, and 2 `vehicle` nodes.
- All 275 component nodes use namespace `vkng`.
- The checked component namespace/external-id pair query returned no duplicates.
- `vkng_relationship` contains 726 rows; Wrynch vehicle links: 2; Wrynch observation links: 363.
- The four exposed integration RPC signatures were confirmed: `vkng_get_wrynch_component_history`, `vkng_record_wrynch_observation`, `vkng_record_wrynch_observations`, and `vkng_resolve_wrynch_vehicle`. The history RPC accepts `p_component_external_id text`.

### Live parity result

A direct comparison of all 282 Wrynch candidate class names against live `vkng_node.external_id` in namespace `vkng` found **275 exact matches and 7 missing candidates**:

- `power_steering_fluid`
- `differential_fluid`
- `transfer_case_fluid`
- `manual_transmission_fluid`
- `windshield_washer_fluid`
- `diesel_exhaust_fluid`
- `vin_stamping`

The seven existing entries previously identified in migration 0005 are present in the live catalog. The live catalog therefore contains 268 additional matching candidate IDs beyond those seven migration declarations. This corrects the earlier repository-only coverage statement: **live name coverage is 275/282 (97.5%)**, not 7/282. The migration file review alone was not a complete representation of the live catalog contents.

### Remaining semantic issue and release posture

The four existing fluid candidates that were directly checked (`engine_oil`, `engine_coolant`, `brake_fluid`, and `automatic_transmission_fluid`) are stored as node type `component`, while the Wrynch candidate seed proposes node type `fluid` for fluid-category classes. Exact external-ID existence does not resolve this domain-type mismatch. The missing six fluid concepts also require an explicit decision on whether they should be represented as `fluid` nodes or inspection-addressable `component` nodes.

The mapping registry remains `review_required` with zero approved mappings. No mapping was activated, no database writes or migrations were performed, and no production deployment was made. Next engineering step: build a machine-checkable parity report and semantic review queue, then resolve fluid modelling and `vin_stamping` before any mapping approval.


### RPC security boundary check

The three inspected Wrynch integration functions are marked `SECURITY DEFINER` and have a fixed `search_path` of `pg_catalog, public`. Their EXECUTE privileges are restricted to `service_role`: `anon` and `authenticated` have no EXECUTE privilege on the four checked Wrynch RPCs (history, single observation, batch observations, and vehicle resolution). This matches the intended server-to-server boundary, provided the Wrynch service credential remains server-only. Do not broaden these grants. Because the functions are privileged, future changes must retain tenant/vehicle ownership checks and receive an adversarial cross-tenant test before release.
