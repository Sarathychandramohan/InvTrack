# InvTrack Architecture Decisions

This register separates decisions reflected in the foundation from proposed domain architecture. “Implemented and verified” means source inspection; it does not imply every runtime scenario has been tested.

## AD-001 — MERN-oriented stack

- **Status:** Accepted
- **Context:** InvTrack needs a JavaScript client, HTTP API, and document database.
- **Decision:** Use React/Vite, Node.js/Express, and MongoDB/Mongoose.
- **Reasoning:** This matches the repository manifests and intended full-stack direction.
- **Alternatives:** Not recorded.
- **Consequences:** JavaScript is shared across layers; MongoDB schema discipline and validation remain important.
- **Implementation status:** Implemented and verified for the foundation; domain modules are absent.
- **Related files:** `client/package.json`, `server/package.json`, `server/src/app.js`, `server/src/config/database.js`.

## AD-002 — React with Vite

- **Status:** Accepted
- **Context:** The frontend is an initial React scaffold.
- **Decision:** Use React and Vite with JavaScript modules.
- **Reasoning:** The client manifest and entry point use this setup.
- **Alternatives:** Not recorded.
- **Consequences:** Vite provides development, build, lint, and preview scripts; product UI remains future work.
- **Implementation status:** Implemented and verified by source inspection; current screen is still the starter scaffold.
- **Related files:** `client/package.json`, `client/src/main.jsx`, `client/src/App.jsx`, `client/vite.config.js`.

## AD-003 — Node.js/Express CommonJS backend

- **Status:** Accepted
- **Context:** Backend modules need one module convention.
- **Decision:** Use Node.js and Express with JavaScript CommonJS.
- **Reasoning:** `server/package.json` declares CommonJS and source uses `require`/`module.exports`.
- **Alternatives:** Not recorded.
- **Consequences:** Backend follows CommonJS while the frontend remains ESM.
- **Implementation status:** Implemented and verified.
- **Related files:** `server/package.json`, `server/src/app.js`, `server/src/server.js`.

## AD-004 — Separate client and server

- **Status:** Accepted
- **Context:** UI and API have different build/runtime concerns.
- **Decision:** Keep the React client under `client/` and Express API under `server/`.
- **Reasoning:** The repository has separate manifests and entry points.
- **Alternatives:** Not recorded.
- **Consequences:** Each application has independent dependencies and scripts; API integration is future work.
- **Implementation status:** Implemented and verified.
- **Related files:** `client/package.json`, `server/package.json`.

## AD-005 — Versioned REST API

- **Status:** Accepted
- **Context:** API evolution should avoid breaking existing clients.
- **Decision:** Expose routes below `/api/v1`; health, auth, category, product, and supplier routes currently exist.
- **Reasoning:** The foundation already uses this prefix.
- **Alternatives:** Not recorded.
- **Consequences:** Future modules should be added under the versioned prefix.
- **Implementation status:** Implemented and verified for health only.
- **Related files:** `server/src/app.js`, [`API-DOCUMENTATION.md`](../../API-DOCUMENTATION.md).

## AD-006 — Environment validation at startup

- **Status:** Accepted
- **Context:** Invalid configuration should stop startup clearly.
- **Decision:** Load dotenv values and validate them with Zod before startup.
- **Reasoning:** The configuration module validates environment shape, URL, port range, and defaults.
- **Alternatives:** Not recorded.
- **Consequences:** Invalid configuration throws before the server starts.
- **Implementation status:** Implemented and verified by source inspection.
- **Related files:** `server/src/config/environment.js`, `server/.env.example`.

## AD-007 — Centralized errors and security middleware

- **Status:** Accepted
- **Context:** Common request processing and errors should be consistent.
- **Decision:** Use Helmet, configured CORS, Morgan, JSON parsing, cookie parsing, rate limiting, 404 forwarding, and one final error handler.
- **Reasoning:** These are present in the Express app.
- **Alternatives:** Not recorded.
- **Consequences:** Requests receive common protections and JSON errors. Authentication and catalog routes are implemented; inventory routes are not.
- **Implementation status:** Implemented and verified by source inspection; runtime evidence is in [`TESTING.md`](../../TESTING.md).
- **Related files:** `server/src/app.js`, `server/src/config/environment.js`.

## AD-008 — Business-level data isolation

- **Status:** Proposed
- **Context:** Businesses must not see or mutate another business's records.
- **Decision:** Scope business-owned reads/writes to authenticated business context with server-side ownership checks.
- **Reasoning:** Tenant isolation is a core requirement and security boundary.
- **Alternatives:** Not recorded.
- **Consequences:** Authentication, authorization, query filters, indexes, and tests must enforce it.
- **Implementation status:** Not implemented.
- **Related files:** [`DATABASE-DESIGN.md`](../../DATABASE-DESIGN.md), [`PROJECT-REQUIREMENTS.md`](../../PROJECT-REQUIREMENTS.md).

## AD-009 — Batch-level inventory and stock ledger

- **Status:** Proposed
- **Context:** Food inventory requires expiry, recall, and supplier traceability.
- **Decision:** Track stock by business, product, batch, and warehouse; retain an append-oriented movement ledger and operational balances.
- **Reasoning:** Product totals cannot provide required traceability.
- **Alternatives:** Not recorded.
- **Consequences:** Stock-changing operations must preserve movement/balance consistency and auditability.
- **Implementation status:** Partial. Batch, batch-status-event, inventory-balance, stock-movement, stock-operation, and warehouse models exist, as do quantity/date, FEFO, and stock-operation helper utilities. No inventory HTTP workflows or transaction-backed stock mutation service exist.
- **Related files:** [`DATABASE-DESIGN.md`](../../DATABASE-DESIGN.md), [`PROJECT-REQUIREMENTS.md`](../../PROJECT-REQUIREMENTS.md).

## AD-010 — Reservation separation and FEFO allocation

- **Status:** Proposed
- **Context:** Reservations are commitments, not physical movements, and dispatch should prefer earliest expiry.
- **Decision:** Keep reservations separate from movements and allocate eligible batches by FEFO with deterministic tie-breaking.
- **Reasoning:** This avoids double allocation and supports food-safety workflows.
- **Alternatives:** Not recorded.
- **Consequences:** Eligibility, concurrency, and idempotency need server-side design.
- **Implementation status:** Not implemented.
- **Related files:** [`DATABASE-DESIGN.md`](../../DATABASE-DESIGN.md), [`PROJECT-REQUIREMENTS.md`](../../PROJECT-REQUIREMENTS.md).

## AD-011 — Replica set for multi-document transactions

- **Status:** Deferred
- **Context:** Receiving, reservations, dispatch, returns, and balances may span documents.
- **Decision:** Use MongoDB multi-document transactions where atomic cross-document updates are required, with replica-set or sharded support.
- **Reasoning:** MongoDB transactions require replica-set or sharded deployment support.
- **Alternatives:** Single-document atomic updates where the invariant fits one document; not sufficient for every workflow.
- **Consequences:** Database setup must support transactions before those modules are enabled.
- **Implementation status:** Deferred for stock workflows. MongoDB currently runs standalone (`setName=null`), so transaction-dependent operations are blocked until a supported replica-set or sharded topology is configured. Inventory models/helpers exist, but transaction-backed stock workflows do not.
- **Related files:** [`DATABASE-DESIGN.md`](../../DATABASE-DESIGN.md), [`AI-WORKFLOW.md`](../../ai-development/AI-WORKFLOW.md).
