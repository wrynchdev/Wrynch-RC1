# Embedded VKNG domain

This directory contains VKNG's application-independent vehicle-intelligence domain embedded in the Wrynch application.

- `domain/` contains pure TypeScript vocabulary, graph semantics, fitment, configuration conditions, temporal state, evidence/provenance, diagnostics, vision grounding, substitutions, and confidence propagation.
- `adapters/wrynch.ts` preserves the Wrynch integration contract. It is a contract and validation layer, not yet a concrete persistence adapter.
- `index.ts` is the internal public API.

The module is intentionally not wired directly to React components, Supabase clients, or browser storage. Wrynch server/application services must provide tenant context, authorization, persistence, and conversion from legacy inspection identifiers.

Do not import the ontology linter from browser bundles; it uses Node filesystem APIs. Ontology artifacts and database migrations must be reconciled and reviewed separately before use.
