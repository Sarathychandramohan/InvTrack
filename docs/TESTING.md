# InvTrack Testing Record

## Verification status

This document distinguishes developer-reported local results from checks independently executed during this documentation review. Source inspection confirms authentication, business bootstrap, and catalog CRUD code are present. The developer reports that 64 backend tests, frontend lint, and the frontend production build passed locally; these results were not independently reproduced in this environment.

The earlier milestone inventory below describes historical test files and counts, not the current complete test set. The developer's current local report is 64 passing backend tests plus passing frontend lint and production build.

- `server/tests/unit/auth.test.js`: authentication service, password policy, JWT authentication, role authorization, tenant-filter precedence, and registration rollback.
- `server/tests/unit/catalog-validation.test.js`: Category, Product, and Supplier schema/index declarations; request validation; product category IDs; pagination defaults and limits.
- `server/tests/unit/catalog.test.js`: catalog tenant scoping, duplicate mapping, soft deactivation, category ownership/status checks, category response isolation, update hardening, and Staff read/write route permissions.

These are unit/service/router tests using fake model records where noted. They do not prove live MongoDB persistence, actual index creation, or every mounted HTTP route with a real database.

## Developer-reported milestone results

| Milestone | Command/environment | Reported result | Evidence status |
|---|---|---|---|
| First Stage 2A verification | Node.js `v26.15.0`; `node --test server/tests` | 14 passed, 0 failed | Developer-reported; not independently reproduced in this review |
| First Stage 2B schema/validation milestone | Node.js `v26.15.0`; `node --test server/tests` | 20 passed, 0 failed, including the 14 Stage 2A tests and 6 initial Stage 2B tests | Developer-reported; not independently reproduced in this review |

The 14- and 20-test results below are historical milestone reports. The current 64-test result is developer-reported and has not been independently reproduced here. None of these test results establishes live MongoDB integration or transaction-backed stock workflows.

## Independently executed during this review

No automated test command was executed as part of this documentation review. The implementation, test files, route wiring, validators, and model declarations were inspected directly. Accordingly, no independently executed pass/fail result is claimed. In particular, no live MongoDB integration or transaction-backed stock workflow was verified; MongoDB currently runs standalone (`setName=null`).

## Existing developer-reported checks

The repository history also records developer-reported checks for backend syntax, environment validation, MongoDB connection, startup/listening, health (`200`), malformed JSON (`400`), unknown routes (`404`), rate limiting (`429`), and ignore rules. Those results were not rerun for this review. Static inspection confirms the centralized error handler, rate-limit middleware, health route, and route wiring; static inspection is not runtime verification.

## Current test coverage and limitations

The present unit tests cover:

- registration bootstrap creates a Business, Warehouse, and Owner User, stores a password hash, rejects duplicate email, validates input, applies the bcrypt 72-byte rule, and compensates for a warehouse-write failure;
- login returns a JWT for valid credentials and rejects incorrect credentials or oversized passwords;
- bearer authentication rejects missing, invalid, and expired tokens and reloads active User and Business records;
- role middleware allows configured roles and rejects Staff for write-role checks;
- business-scoped filters overwrite caller-supplied `businessId`;
- category normalization and business-scoped uniqueness declarations;
- product SKU normalization and business-scoped uniqueness declarations;
- supplier listing index declaration without a uniqueness assumption;
- strict catalog create/update validation, pagination defaults/cap, supported sort fields, and valid product category IDs;
- category, product, and supplier service tenant scoping and duplicate-key mapping;
- product assignment requiring an active category in the same business;
- product category response lookup staying within the authenticated business;
- soft deactivation and repeated deactivation behavior;
- Staff catalog reads being allowed while Staff writes are rejected before service invocation.

The tests do not establish:

- full HTTP integration for registration, login, profile, logout, and all mounted catalog routes against MongoDB;
- actual MongoDB persistence, generated indexes, unique-index enforcement, or ObjectId behavior in a running database;
- production error masking and rate-limit behavior through a deployed process;
- token revocation after logout (logout is intentionally stateless);
- transaction behavior, concurrent writes, or deployment behavior.

## Required future integration checks

Run these checks in a configured environment with a real MongoDB instance and an active Node.js version:

1. Register a business and verify the Business, initial active Warehouse, and Owner User are persisted with no returned password data.
2. Log in with valid and invalid credentials; verify inactive users and suspended businesses cannot authenticate.
3. Call the authenticated profile endpoint and verify the returned user/business context.
4. Verify business isolation for category, product, and supplier list/get/update/deactivate operations.
5. Verify Staff can read catalog resources but receives `403` for create, update, and deactivate.
6. Attempt cross-business resource access and confirm it is not disclosed (`404`/not found behavior).
7. Verify duplicate email, duplicate category names after case/whitespace normalization, and duplicate SKU after uppercasing return the documented conflicts when real indexes are present.
8. Verify product category assignment rejects a foreign or inactive category and accepts an active category in the same business.
9. Verify soft deactivation retains the record, appears with `status=inactive`, is excluded with `status=active`, prevents update, and remains idempotent.
10. Inspect MongoDB with `listIndexes()` and confirm the declared unique and tenant/listing indexes for User, Warehouse, Category, Product, and Supplier actually exist.
11. Exercise malformed JSON, validation errors, unknown routes, health, API/auth rate limits, and production `500` masking through the mounted Express app.
12. Test registration rollback and shutdown/listen-failure cleanup with observable database state.

## Test command

The intended command is:

```text
node --test server/tests
```

This command must be rerun after Node.js is configured. Its result should be recorded separately for the pre-CRUD milestones and the current complete test set; a future passing milestone must not be inferred from the earlier 14- or 20-test reports.
