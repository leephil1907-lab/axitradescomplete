# AxiTrades MetaTrader integration

## Scope

AxiTrades will retain its existing customer identity, PostgreSQL database, wallet,
administration console, and Web Trader. MT4 and MT5 are separate execution
platforms connected through authorized broker/provider adapters.

The account model is hybrid:

- Managed accounts are provisioned by an authorized provider on behalf of AxiTrades.
- External accounts are linked only through a provider-supported authorization flow.
- MT4 and MT5 have separate adapters and platform-specific execution semantics.
- Copy trading uses a shared orchestration/risk layer with separate MT4 and MT5
  execution adapters.

## Current implementation boundary

The initial foundation adds:

- A typed provider contract in `server/metatrader/types.ts`.
- An explicit provider registry in `server/metatrader/providerRegistry.ts`.
- An authenticated, read-only status endpoint at `GET /api/metatrader/status`.
- Tests proving that missing or failing provider integrations fail closed.

No broker adapter is registered by default. Therefore both platforms report
`PROVIDER_NOT_CONFIGURED`; this is intentional and prevents the application
from representing a promotional screen or local Web Trader simulation as a live
MetaTrader connection.

## External dependencies required before live trading

1. An authorized MT5 broker/server provider agreement and technical credentials.
2. For MT4, access to an existing licensed MT4 server/provider arrangement.
3. Provider documentation and sandbox/demo credentials for account provisioning,
   account snapshots, positions, orders, history, and trade execution.
4. Written confirmation of permitted external-account linking and copy-trading
   workflows.
5. Applicable brokerage, client-money, execution, and copy-trading permissions.

Credentials must be stored as Render secrets, never committed to Git, returned to
the browser, or stored as customer website passwords.

## Data and migration policy

No database migration is included in this foundation. Before introducing trading
account tables, inspect the live PostgreSQL schema and existing account/ledger
relationships. Migrations must be versioned, transactional where supported,
backward-compatible, and accompanied by backup and rollback procedures.

The eventual account model should keep provider identifiers separate from AxiTrades
user IDs and should record provider, platform, environment (demo/live), account
identifier, currency, status, timestamps, and an auditable ownership link.

Trading balances and positions must be provider-sourced. Wallet-to-trading transfers
must be explicit ledger transactions with idempotency keys and reconciliation;
Stripe card receipt remains separate from trading-account funding.

## Planned delivery sequence

1. Verify provider contracts, licences, API access, and demo environments.
2. Implement and test the MT5 provider adapter.
3. Implement the MT4 adapter against an existing licensed provider.
4. Add managed account provisioning and authorized external account linking.
5. Add provider-sourced account, position, order, and history synchronization.
6. Add copy-trading orchestration, per-platform execution adapters, allocation,
   follower risk limits, kill switches, and execution reconciliation.
7. Add admin workflows and operational monitoring.
8. Complete demo certification and controlled production rollout.

## Safety invariants

- No simulated provider, fabricated account, balance, performance, or execution.
- No customer MetaTrader password collection as a substitute for provider OAuth/API.
- No trading endpoint becomes active without a registered, verified provider.
- No wallet balance changes merely because a provider request was submitted.
- No production migration or live trading activation as part of this foundation.
