# InvTrack API Documentation

## Scope and status

This describes the API currently present in `server/src`. It is a local development foundation, not a completed inventory service. Planned modules below are not routes.

## Base URL and version

- Local base URL: `http://localhost:5000` when `PORT=5000` is used.
- Version prefix: `/api/v1`.
- CORS uses configured `CLIENT_ORIGIN`; no deployment URL is defined.

## Request processing

Requests pass through Helmet, CORS restricted to the configured client origin, Morgan combined logging, JSON parsing with a 1 MB limit, and cookie parsing. Rate limiting applies below `/api/v1`: 100 requests per IP in a 15-minute window. The app disables `x-powered-by`.

The API does not authenticate requests. Cookies are parsed, but no session or JWT middleware is installed. `jsonwebtoken` and `bcryptjs` are manifest dependencies but are not used by current source.

## Implemented endpoint

### `GET /api/v1/health`

Purpose: Return a basic process/API health payload.

Authentication: None.

Request parameters/body: None.

Example request:

```http
GET /api/v1/health HTTP/1.1
Host: localhost:5000
Accept: application/json
```

Successful response (`200`):

```json
{
  "status": "ok",
  "service": "invtrack-api",
  "timestamp": "2026-12-13T00:00:00.000Z"
}
```

The timestamp is generated at request time; the value above is illustrative.

Possible errors: `429 Too Many Requests` when the API limit is exceeded, or `500 Internal Server Error` for an unexpected failure.

Implementation status: **Implemented and verified** by source inspection; HTTP 200 is also developer-reported in [`TESTING.md`](TESTING.md).

## Common error behavior

Unknown routes are forwarded as `404` and return JSON such as:

```json
{"error":"Route not found: GET /api/v1/unknown"}
```

Malformed JSON is handled by centralized middleware; HTTP 400 is developer-reported. The final handler accepts integer `error.status` or `error.statusCode` from 400 through 599, otherwise uses 500. It logs 5xx errors. In production, 5xx responses use `{"error":"Internal server error"}`; outside production they use the error message. Stack traces are not included.

## Planned API modules

Authentication/business management, users, products/categories, suppliers/customers, purchase orders, partial receiving, batches, stock movements/balances, reservations, sales orders, dispatch, returns/inspection, recalls/release, dashboards, and reports are product objectives only. No routes for them exist.

## Related documentation

- [`USER-GUIDE.md`](USER-GUIDE.md) — local startup.
- [`DATABASE-DESIGN.md`](DATABASE-DESIGN.md) — database status and proposals.
- [`TESTING.md`](TESTING.md) — verification evidence.
