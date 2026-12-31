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
