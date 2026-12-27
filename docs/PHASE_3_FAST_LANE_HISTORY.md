# Phase 3 — On-demand VKNG component history

## Scope

The inspection component screen now exposes a collapsed **VKNG component history** disclosure. It is intentionally separate from the rating, measurement, photo, and voice-note controls so technicians can keep moving through the inspection without waiting for intelligence lookups.

## Client behavior

- History is requested only when a technician expands the disclosure.
- The request uses the existing authenticated `fn()` API helper and sends only `inspectionId` and the Wrynch ontology `className`.
- The panel renders confirmed observations with their observation date, summary, optional vehicle position, evidence count, review status, and optional rating.
- Loading, request failure/retry, no-history, unmapped-component, insufficient-identity, and conflicted-identity states are distinct.
- The disclosure stays closed by default and does not modify inspection data.
- Existing Wrynch visit history remains available through the existing **History** link.

## Security boundary

The browser does not send or receive a shop/tenant identifier, VKNG service credential, or canonical vehicle UUID. The authenticated server route verifies access to the inspection, derives the shop from that inspection, resolves the vehicle through VKNG, and queries history using the tenant and canonical vehicle IDs on the server.

## Mapping status

The source-controlled Wrynch-to-VKNG registry remains `review_required` with no approved mappings. Until a mapping is reviewed and approved against the live VKNG catalog, the panel correctly reports that the component is not mapped and displays no VKNG observations. This is intentional; candidate identifiers are not treated as production truth.

## Verification status

- UI implementation committed to `unified-wrynch-vkng`.
- GitHub Actions passed TypeScript typechecking, the automated test suite, database-rule checks, and the production build on the current branch. The connected-app browser test was still running at the last status check.
- No database migration, production deployment, or production data change was performed.
