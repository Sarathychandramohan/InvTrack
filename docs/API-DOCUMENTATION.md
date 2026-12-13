# InvTrack API Documentation

## Scope and status

This document describes the HTTP API implemented in `server/src` for Stage 2A (authentication and business bootstrap) and Stage 2B (category, product, and supplier catalog foundation). It documents source behavior; the latest catalog CRUD implementation remains pending full runtime verification.

## Base URL and request processing

- Local base URL: `http://localhost:5000` when the configured port is 5000.
- API prefix: `/api/v1`.
- JSON request limit: 1 MB.
- API rate limit: 100 requests per IP per 15 minutes on `/api/v1`.
- Registration and login have an additional limit of 10 requests per IP per 15 minutes.
- CORS allows the configured client origin. Helmet, Morgan, cookie parsing, and JSON parsing are also enabled.

Authentication uses stateless JWT bearer tokens in `Authorization: Bearer <token>`. The token contains the user subject and expires according to the configured JWT expiry (30 minutes by default). Logout does not revoke a token; the client must discard it, and it remains usable until expiry. Cookies are not used for authentication.

## Authentication and authorization

All catalog routes require an active JWT, active user, and active business. Catalog reads are available to Owner, Admin, Manager, and Staff. Catalog create, update, and deactivate operations are available only to Owner, Admin, and Manager. The API derives `businessId` from the authenticated user; request bodies and query strings cannot select another business.

## Implemented endpoints

### Health

#### `GET /api/v1/health`

Authentication: none. Body and parameters: none.

Success (`200`):

```json
{
  "status": "ok",
  "service": "invtrack-api",
  "timestamp": "2026-12-13T00:00:00.000Z"
}
```

`timestamp` is generated at request time. Possible errors include `429` from the API limiter and `500` for an unexpected failure.

### Authentication

#### `POST /api/v1/auth/register`

Authentication: none. Creates one Business, one active Warehouse, and the initial active Owner User. `businessId` and `role` are not accepted from the client.

Request JSON:

```json
{
  "name": "Asha Rao",
  "email": "asha@example.test",
  "password": "use-a-long-unique-password",
  "businessName": "Example Foods",
  "businessContactEmail": "owner@example.test",
  "businessContactPhone": "+91 90000 00000",
  "warehouseName": "Main Warehouse"
}
```

Required fields are `name`, `email`, `password`, and `businessName`. `warehouseName` defaults to `Main Warehouse`; business contact fields are optional. Names are trimmed and limited to 120 characters. Emails are trimmed, validated, lowercased, and limited to 254 characters. Passwords are 12–128 characters by schema and must not exceed 72 UTF-8 bytes for bcrypt. Unknown fields are rejected.

Success (`201`, `Cache-Control: no-store`):

```json
{
  "token": "<jwt>",
  "user": {
    "id": "<user-id>",
    "name": "Asha Rao",
    "email": "asha@example.test",
    "businessId": "<business-id>",
    "role": "Owner",
    "status": "active"
  }
}
```

Errors: `400` validation or password-length failure; `409` duplicate email; `429` rate limit; `500` registration failure. Registration uses compensating deletes if a later bootstrap write fails.

#### `POST /api/v1/auth/login`

Authentication: none.

Request JSON: `email` and `password`. The same email and password validation rules apply; unknown fields are rejected.

Success (`200`, `Cache-Control: no-store`): same `{ token, user }` structure as registration.

Errors: `400` invalid request or bcrypt-length failure; `401` invalid credentials, disabled user, or inactive/missing business; `429` rate limit.

#### `GET /api/v1/auth/me`

Authentication: active bearer token. Body: none.

Success (`200`):

```json
{
  "user": {
    "id": "<user-id>",
    "name": "Asha Rao",
    "email": "asha@example.test",
    "role": "Owner",
    "businessId": "<business-id>"
  },
  "business": {
    "id": "<business-id>",
    "name": "Example Foods",
    "status": "active"
  }
}
```

Errors: `401` missing, invalid, expired, disabled-user, or inactive-business token.

#### `POST /api/v1/auth/logout`

Authentication: active bearer token. Body: none.

Success (`200`):

```json
{
  "message": "Logged out. Discard the bearer token; it remains valid until expiry.",
  "tokenExpiresIn": "<configured JWT expiry>"
}
```

Errors: `401` missing, invalid, or expired token.

### Catalog resources

The following routes share the same CRUD behavior. Replace `{resource}` with `categories`, `products`, or `suppliers`.

| Method | Path | Auth | Roles | Result |
|---|---|---|---|---|
| `GET` | `/api/v1/{resource}` | Required | All roles | Paginated list |
| `POST` | `/api/v1/{resource}` | Required | Owner, Admin, Manager | Create active record |
| `GET` | `/api/v1/{resource}/{id}` | Required | All roles | One tenant record |
| `PATCH` | `/api/v1/{resource}/{id}` | Required | Owner, Admin, Manager | Update active record |
| `DELETE` | `/api/v1/{resource}/{id}` | Required | Owner, Admin, Manager | Set status to inactive |

`{id}` must be a 24-character hexadecimal MongoDB ObjectId. A record in another business is treated as not found (`404`). `DELETE` is a soft deactivation, not physical deletion. Inactive records remain retrievable by ID and can be listed with `status=inactive`, but cannot be updated; repeated deactivation returns the inactive record.

#### Catalog request fields

| Resource | Create fields | Update fields | Rules |
|---|---|---|---|
| Category | `name`, optional `description` | Any non-empty subset | Name trimmed, 1–120 chars; description trimmed, max 500; name is case-insensitively unique per business |
| Product | `sku`, `name`, optional `description`, optional `categoryId`, `unitOfMeasure` | Any non-empty subset; `categoryId` may be `null` to clear | SKU trimmed and uppercased, 1–64 chars; name 1–120; description max 500; unit 1–32; category must be active and in the same business |
| Supplier | `name`, optional `contactName`, `email`, `phone`, `address` | Any non-empty subset | Name 1–120; contact name max 120; email normalized/lowercased and max 254; phone max 40; address fields: `line1` 160, `city` 100, `region` 100, `postalCode` 24, `country` 80 |

All catalog write bodies are strict: unknown fields, `businessId`, `status`, and MongoDB update operators are rejected. Empty update bodies are rejected. Category and supplier names are not required to be globally unique; supplier records have no unique contact index.

#### Catalog list query

All list routes support:

| Query parameter | Values/default |
|---|---|
| `page` | Positive integer; default `1` |
| `limit` | Positive integer; default `20`, capped at `100` |
| `sortBy` | Category/supplier: `name`, `createdAt`, `updatedAt`; product also supports `sku`; default `createdAt` |
| `sortOrder` | `asc` or `desc`; default `desc` |
| `status` | `active` or `inactive` |
| `q` | Trimmed search text, 1–100 chars; searches category name, product name/SKU, or supplier name/contactName/email |
| `categoryId` | Product only; valid ObjectId filter |

Unknown query fields are rejected. Results are restricted to the authenticated business and use deterministic `_id` tie-breaking after the requested sort.

List success (`200`):

```json
{
  "data": [{
    "id": "<id>",
    "businessId": "<business-id>",
    "name": "Example",
    "status": "active",
    "createdAt": "<iso-date>",
    "updatedAt": "<iso-date>"
  }],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

For `GET /{resource}/{id}`, and for `POST`, `PATCH`, and `DELETE`, success is `{ "data": <record> }` with status `200` except create, which is `201`. Product records additionally include `category`: the same-business category summary `{ id, name, status }`, or `null` when absent/unavailable. Responses expose `id` rather than `_id` and do not expose `__v` or Category `normalizedName`.

### HTTP errors

Validation errors return `400`:

```json
{
  "error": "Request validation failed",
  "details": [{ "field": "name", "message": "..." }]
}
```

Other errors use `{ "error": "<message>" }`. Common statuses are `401` authentication failure, `403` insufficient role, `404` unknown route or tenant record, `409` duplicate account/category/SKU value, `429` rate limit, and `500` unexpected server failure. Unknown routes identify the method and URL. In production, `500` responses are masked as `Internal server error`; stack traces are not returned.

## Verification status

The endpoint and response descriptions above are based on source inspection. The developer reports that 64 backend tests, frontend lint, and the frontend production build passed locally. These results have not been independently reproduced in this environment. See [`TESTING.md`](TESTING.md).

## Not implemented in Stage 2

Inventory-related Mongoose models and helper utilities exist, but no HTTP routes currently exist for user administration, customers, purchase orders, goods receipts, batches, stock movements/balances, reservations, sales orders, dispatch, returns, recalls, dashboards, or reports. MongoDB currently runs standalone (`setName=null`); transaction-dependent stock workflows are blocked until a supported replica-set or sharded topology is configured. No transaction-backed stock mutation workflows are implemented.
