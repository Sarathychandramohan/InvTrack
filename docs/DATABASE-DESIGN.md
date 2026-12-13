# InvTrack Database Design

This document distinguishes the database foundation that exists from proposed domain architecture. Proposed collections are not Mongoose models yet.

## Part 1 — Current implementation

### Connection and configuration

The server uses Mongoose and calls `mongoose.connect(environment.MONGODB_URI)` in `server/src/config/database.js`. `MONGODB_URI` is loaded through dotenv and validated by Zod. If absent, the current default is the local `invtrack` database URI. The example file documents this development shape without exposing a secret.

`connectDatabase()` logs success and converts connection failures into `Unable to connect to MongoDB` after logging server-side. `disconnectDatabase()` disconnects when Mongoose is not already disconnected. Startup connects before listening; shutdown disconnects after HTTP close. If listen fails after connection, startup attempts cleanup and preserves the original error.

### Actual models and schemas

No Mongoose models or schemas are present. `server/src/models/` contains only `.gitkeep`; there are no collections, indexes, migrations, repositories, or domain persistence services.

## Part 2 — Planned database architecture

These entities are proposed from project requirements. Field names are guidance, not implemented schemas. Every business-owned document should carry `businessId` unless inherently global.

| Collection/entity | Proposed purpose and fields | Relationships and indexes |
|---|---|---|
| Business | Tenant identity, name, status, audit timestamps. | Parent for business-owned records. |
| User | Identity, business, role, password hash/status, audit timestamps. | Belongs to Business; login uniqueness to be finalized. |
| Warehouse | Business warehouse identity, address/status. | Belongs to Business; code unique per business. |
| Product | Business SKU, name, category, units, reorder settings, active status. | SKU unique per business; references Category. |
| Category | Business category name and status. | Belongs to Business. |
| Supplier | Supplier identity and contact details. | Belongs to Business; referenced by purchase orders. |
| Customer | Customer identity and contact details. | Belongs to Business; referenced by orders/returns. |
| Purchase Order | Supplier, lines, quantities, status, dates, business. | Lines reference Product; receiving tracks ordered/received. |
| Goods Receipt | Purchase order, warehouse, received lines, status, timestamps. | Creates/links batches; supports partial receiving. |
| Batch | Product, batch number, expiry, received quantity, supplier/receipt, warehouse, status. | Batch number unique per business and product. |
| Stock Movement | Business, warehouse, product, batch, type, quantity, source, actor, timestamp. | Append-oriented ledger; index by business/warehouse/product/batch/time. |
| Batch Balance | Product, batch, warehouse, physical/reserved/sellable/available quantities, version. | Unique per business/product/batch/warehouse. |
| Reservation | Business, order, warehouse, product, batch, quantity, status, expiry, actor. | References order and balance; separate from movement. |
| Sales Order | Customer, lines, requested quantities, status, business, dates. | Lines reference Product; allocations reference batches. |
| Dispatch | Sales order, warehouse, allocated batches, quantities, actor/time. | Produces stock movements and changes reservations. |
| Return | Customer/order, returned lines/batches, warehouse, reason, inspection status. | Inspection precedes sellable restoration. |
| Recall and batch status | Recall event, affected batches, reason, status, dates; statuses include expired, recalled, blocked, damaged, quarantined, released. | Status controls reservation/dispatch/release. |
| Audit information | Actor, action, entity/reference, before/after or event details, timestamp, business. | Index by business/entity/time. |

### Business constraints

- Business-level data isolation is mandatory; authorization must derive and enforce business context.
- SKU uniqueness is per business; batch number uniqueness is per business and product.
- Every stock-bearing record is associated with a warehouse.
- Goods receipts may be partial, but received quantity cannot exceed the purchase order.
- Stock operations cannot create negative physical, sellable, available, or reserved quantities.
- Physical stock movements and reservations are separate; reserving is not a movement.
- FEFO selects the earliest-expiring eligible batch with deterministic tie-breaking.
- Expired, recalled, blocked, damaged, and quarantined batches cannot be reserved or dispatched.
- Returned goods require inspection and disposition before sellable restoration.

### Transactions and indexes

Receiving, allocation, dispatch, returns, and other multi-document workflows may require MongoDB transactions so movement, balance, reservation, and order state remain atomic. Multi-document transactions require replica-set or sharded support; standalone MongoDB is insufficient. Current connection code does not configure transactions or a replica set, so this is planned/deferred. Listed indexes are design targets and require review against actual queries.
