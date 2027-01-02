# Embedded VKNG domain

This directory contains a source snapshot of selected VKNG application-independent domain modules used for Wrynch-side adapter contracts and isolated tests. VKNG remains an independent service and the authoritative owner of canonical vehicle intelligence and persistence. This snapshot is not a second deployed VKNG runtime.

- `domain/` contains pure TypeScript vocabulary, graph semantics, fitment, configuration conditions, temporal state, evidence/provenance, diagnostics, vision grounding, substitutions, and confidence propagation.
- `adapters/wrynch.ts` preserves the Wrynch integration contract. It is a contract and validation layer, not yet a concrete persistence adapter.
- `index.ts` is the internal public API.

The snapshot is intentionally not wired directly to React components, Supabase clients, or browser storage. Do not treat it as the canonical intelligence runtime or persistence layer. Wrynch server/application services provide caller authorization, tenant context, and conversion from legacy inspection identifiers; canonical intelligence and persistence are provided by the independent VKNG service through its server-to-server API.

Do not import the ontology linter from browser bundles; it uses Node filesystem APIs. Ontology artifacts and database migrations must be reconciled and reviewed separately before use.
