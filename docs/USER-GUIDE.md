# InvTrack Developer Setup Guide

## Project overview

InvTrack is intended to become a batch-level inventory and supply-traceability application for packaged-food distributors and wholesalers. The current implementation is the initial foundation: an Express/Mongoose backend with a health route and a React/Vite starter frontend. Authentication, inventory workflows, domain models, and API integration are not implemented.

## Prerequisites

- Node.js and npm. No `.nvmrc` or engines field is present; use a currently supported Node.js release compatible with the dependencies.
- Git and PowerShell or another terminal.
- Local MongoDB, or a MongoDB URI supplied through environment configuration.
- A browser for the Vite client.

No deployment provider or production environment is defined.

## Repository structure

```text
client/                 React/Vite starter application
server/                 Express API application
server/src/app.js       Middleware, health route, 404/error handling
server/src/server.js    Database-first startup and graceful shutdown
server/src/config/      Environment and database helpers
docs/                   Project documentation
```

The server has placeholder directories for future models/services/jobs/tests, but no domain implementation.

## Install dependencies

```powershell
cd D:\InvTrack\server
npm install

cd D:\InvTrack\client
npm install
```

## Configure the backend

```powershell
cd D:\InvTrack\server
Copy-Item .env.example .env
```

The example documents `NODE_ENV`, `PORT`, `MONGODB_URI`, and `CLIENT_ORIGIN`. Keep real credentials and private values out of documentation and version control. `CLIENT_ORIGIN` must be a valid URL.

## Start MongoDB

Start MongoDB using the installation's normal local service or command. The default URI is `mongodb://127.0.0.1:27017/invtrack`. The current connection code does not configure a replica set; future transaction workflows will need replica-set support.

## Start the backend

```powershell
cd D:\InvTrack\server
npm start
```

For automatic restart:

```powershell
npm run dev
```

The server validates configuration, connects to MongoDB, then listens on port 5000 by default. Ctrl+C invokes shutdown handlers that close HTTP and disconnect Mongoose.

## Start the frontend

```powershell
cd D:\InvTrack\client
npm run dev
```

The client also provides `npm run build`, `npm run lint`, and `npm run preview`. It is the generated React/Vite scaffold showing starter imagery, a counter, and Vite/React links. It has no login, dashboard, inventory screen, API client, protected routing, or business workflow.

## Verify the backend

With MongoDB and backend running:

```powershell
Invoke-WebRequest http://localhost:5000/api/v1/health
```

Expected result: HTTP 200 with `status: "ok"`, service `invtrack-api`, and a generated timestamp. See [`API-DOCUMENTATION.md`](API-DOCUMENTATION.md) and [`TESTING.md`](TESTING.md).

## Common problems and troubleshooting

- **Invalid environment:** Check `.env`, especially valid `CLIENT_ORIGIN` and a port from 1–65535.
- **MongoDB failure:** Confirm MongoDB is running and `MONGODB_URI` is correct; startup stops when connection fails.
- **Port in use:** Change `PORT` or stop the occupying process. Cleanup after listen failure is implemented, but its runtime test is pending.
- **CORS failure:** Set `CLIENT_ORIGIN` to the exact Vite origin and restart the backend.
- **HTTP 429:** The API foundation allows 100 requests per IP per 15-minute window below `/api/v1`.
- **No inventory functionality:** This is expected; routes, schemas, authentication, and workflows are planned, not implemented.
