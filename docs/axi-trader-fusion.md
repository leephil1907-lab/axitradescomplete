# AXI-Trader backend fusion

## Integration decision

`axitradescomplete` remains the production application because it is the existing Vite/React + Express service with the current AXI website, account interface, public routes, administrative control plane and Render deployment configuration.

`Axi-Trader` is a Next.js App Router application with a Prisma schema. Its routes and Prisma models are not drop-in compatible with the Express application. The integration therefore ports compatible server-side behaviour and security rules rather than copying its Next.js app, Prisma client, or database migrations into this repository.

## Integrated in this branch

- Production health checks now require the core PostgreSQL schema to be initialized and reachable.
- The production container refuses to start without `DATABASE_URL`; it does not silently start with file-backed financial persistence.
- The trading terminal no longer creates local demo fills, settles local P/L, auto-fills pending orders, or edits positions locally.
- `POST /api/orders` requires customer authentication and returns an explicit unavailable response until a real broker execution adapter is implemented. It never creates a fake order or claims a fill.
- Market quote presentation no longer synthesizes bid/ask spreads or high/low values when the provider has not supplied them.
- Market provider status reports the count of genuinely fresh quotes instead of unconditionally reporting the provider as online.
- Render blueprint points the web service at the Pro plan and the canonical `https://axitrades.com` application URL. Admin session and Firebase server credentials are declared as secret environment variables.

## Intentionally not copied

The Axi-Trader Prisma schema uses floating-point fields for balances, transactions and trades. Those models are not copied into the existing PostgreSQL ledger. The current AXI schema uses PostgreSQL `NUMERIC` balances and transaction amounts; financial precision and existing account records must be preserved.

No Prisma migration is run against the existing database. The Express application's SQL schema initialization remains authoritative until a separately reviewed, data-preserving migration is prepared.

## Production blockers that remain

- A real broker execution adapter, broker-side account mapping, order acknowledgement, reconciliation, margin/risk validation and position lifecycle are not present in either repository. Live order submission remains disabled.
- Configure Render secrets for `DATABASE_URL` (provided by the Render database), `ADMIN_SESSION_SECRET` (32+ random characters), Firebase Admin service account JSON, and the existing admin credential variables.
- The separate `admin-console` must be built and deployed as its own service or static site. It is not served from the public website bundle.
- Run `npm run verify` and staging end-to-end checks against a provisioned PostgreSQL database before merging to `main` or promoting the Render deployment.

## Deployment contract

- Runtime: Docker / Node 22.
- Health check: `/api/health`; returns HTTP 503 until PostgreSQL is initialized and reachable.
- Application origin: `https://axitrades.com`.
- Database: the existing Render PostgreSQL database configured by `DATABASE_URL`.
- No generated sample balances, fabricated market quotes, demo order fills, or pre-approved financial actions.
