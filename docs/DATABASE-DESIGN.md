# InvTrack Database Design

## Scope and status

This document records the authentication, catalog, and inventory-related Mongoose models that exist in the working tree. Schema and index declarations are covered by unit tests, but actual MongoDB persistence and index creation have not been independently verified for the latest implementation.

## Database connection

`server/src/config/database.js` connects Mongoose using the configured MongoDB URI. Startup connects before the HTTP server listens; shutdown disconnects after the server closes. Registration currently uses ordered writes for Business, Warehouse, and User with compensating deletion if a later write fails. It does not use a multi-document transaction.

## Implemented models

All implemented schemas use Mongoose timestamps, which add `createdAt` and `updatedAt` as dates. Object references below are MongoDB `ObjectId` values. Unless noted otherwise, string fields are trimmed by the schema and validation also occurs at the request boundary.

### Business

Collection/model: `Business`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `name` | String | Required | Trimmed; max 120 |
| `contactEmail` | String | Optional | Trimmed, lowercased; max 254 |
| `contactPhone` | String | Optional | Trimmed; max 40 |
| `status` | String | Required; default `active` | Enum: `active`, `suspended` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Business is the tenant root. It has no `businessId` field and no declared unique index.

### User

Collection/model: `User`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `name` | String | Required | Trimmed; max 120 |
| `email` | String | Required | Trimmed, lowercased; max 254 |
| `passwordHash` | String | Required | `select: false`; removed from JSON output |
| `businessId` | ObjectId ref `Business` | Required | Also has a non-unique index |
| `role` | String | Required | Enum: `Owner`, `Admin`, `Manager`, `Staff` |
| `status` | String | Required; default `active` | Enum: `active`, `disabled` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Indexes: unique `{ email: 1 }`; non-unique `{ businessId: 1 }`. Email uniqueness is global across businesses, not tenant-scoped. JSON output removes `passwordHash` and `__v`.

### Warehouse

Collection/model: `Warehouse`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `businessId` | ObjectId ref `Business` | Required | Tenant owner |
| `name` | String | Required | Trimmed; max 120 |
| `address` | Nested object | Optional | Optional `line1` max 160, `city` max 100, `region` max 100, `postalCode` max 24, `country` max 80; all trimmed |
| `status` | String | Required; default `active` | Enum: `active`, `inactive` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Unique index: `{ businessId: 1, name: 1 }`. The current registration flow creates the initial active warehouse.

### Category

Collection/model: `Category`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `businessId` | ObjectId ref `Business` | Required | Tenant owner |
| `name` | String | Required | Trimmed; max 120 |
| `normalizedName` | String | Required; internal | Derived as trimmed lowercase name; `select: false` |
| `description` | String | Optional | Trimmed; max 500 |
| `status` | String | Required; default `active` | Enum: `active`, `inactive` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Indexes: unique `{ businessId: 1, normalizedName: 1 }`; non-unique `{ businessId: 1, status: 1, name: 1 }`. JSON output removes `normalizedName` and `__v`. This gives case-insensitive category-name uniqueness within a business.

### Product

Collection/model: `Product`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `businessId` | ObjectId ref `Business` | Required | Tenant owner |
| `sku` | String | Required | Trimmed, uppercased; max 64; unique per business through index |
| `name` | String | Required | Trimmed; max 120 |
| `description` | String | Optional | Trimmed; max 500 |
| `categoryId` | ObjectId ref `Category` | Optional | May be absent; API update may clear it with `null` |
| `unitOfMeasure` | String | Required | Trimmed; max 32 |
| `status` | String | Required; default `active` | Enum: `active`, `inactive` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Indexes: unique `{ businessId: 1, sku: 1 }`; non-unique `{ businessId: 1, categoryId: 1, status: 1 }` and `{ businessId: 1, status: 1, name: 1 }`. The service permits a category only when it is active and belongs to the same business.

### Supplier

Collection/model: `Supplier`.

| Field | Type | Required/default | Constraints |
|---|---|---|---|
| `businessId` | ObjectId ref `Business` | Required | Tenant owner |
| `name` | String | Required | Trimmed; max 120 |
| `contactName` | String | Optional | Trimmed; max 120 |
| `email` | String | Optional | Trimmed, lowercased; max 254 |
| `phone` | String | Optional | Trimmed; max 40 |
| `address` | Nested object | Optional | Same optional address fields and limits as Warehouse |
| `status` | String | Required; default `active` | Enum: `active`, `inactive` |
| `createdAt`, `updatedAt` | Date | Automatic | Mongoose timestamps |

Index: non-unique `{ businessId: 1, status: 1, name: 1 }`. There is no unique supplier-name or contact index in the current schema.

## Relationships and tenant isolation

- A User belongs to one Business through `businessId`.
- A Warehouse, Category, Product, and Supplier belongs to one Business through `businessId`.
- A Product optionally references a Category through `categoryId`; the service validates same-business ownership and active status before assignment.
- Business-owned catalog queries apply the authenticated business context on the server and overwrite any caller-supplied `businessId`.
- Authentication reloads the User and Business and rejects missing, disabled, or inactive records. Catalog services scope list, get, update, and deactivate operations to that business.
- API writes do not accept `businessId` or `status`; new catalog records are created active, and status changes are performed through soft deactivation.

The schema declarations provide indexes, but index creation against a real MongoDB instance is still an outstanding integration check. The current unit tests do not prove cross-business behavior against a live database.

## Status and soft deactivation

Business status is `active` or `suspended`; User status is `active` or `disabled`; Warehouse, Category, Product, and Supplier status is `active` or `inactive`. Catalog `DELETE` sets `status` to `inactive` and retains the document and timestamps. Catalog `PATCH` only updates active records. Inactive records can still be fetched by ID and listed explicitly with `status=inactive`; they are not physically removed.

## Not implemented: future inventory entities

Mongoose schemas exist for Batch, BatchStatusEvent, InventoryBalance, StockMovement, StockOperation, and Warehouse. Helper utilities also exist for quantities, dates, FEFO candidate adaptation/allocation, and stock-operation request canonicalization/idempotency decisions. These are model/helper foundations only: no inventory HTTP routes or transaction-backed stock mutation workflows are implemented. Customer, Purchase Order, Goods Receipt, Reservation, Sales Order, Dispatch, Return, Recall, audit events, and reporting snapshots remain future design areas.

MongoDB currently runs standalone (`setName=null`). Transaction-dependent stock operations are blocked until a supported replica-set or sharded topology is configured. FEFO selection, batch expiry/recall controls, partial receiving, persisted stock ledger/balance updates, reservation separation, non-negative stock enforcement, and transactional multi-document workflows must not be treated as implemented.
