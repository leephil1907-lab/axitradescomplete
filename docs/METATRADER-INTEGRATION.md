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

### Operating model (partner broker)

AxiTrades partners with an MT5 broker / white-label provider:

- Users receive their MT5 trading credentials from AxiTrades (managed accounts
  provisioned by the authorized provider on behalf of AxiTrades).
- Users download the official MetaTrader 5 app from MetaQuotes, select the
  partner broker server (`MT5_SERVER_NAME`) and sign in with those credentials.
- AxiTrades connects account management and funding to the broker's
  infrastructure; the MT5 password is entered only inside MetaTrader itself.

The server name is public display configuration served by
`GET /api/metatrader/terminal-config` (`serverName` per platform, from
`MT4_SERVER_NAME` / `MT5_SERVER_NAME`, with `VITE_*` build-time fallbacks) and
shown on the MT4/MT5 pages and account setup. When unset, the UI states the
server is provided with the account instead of naming one. Actual credential
provisioning remains behind the provider registry (`PROVIDER_NOT_CONFIGURED`
until an authorized adapter is installed) — see "Current implementation
boundary".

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

## Browser terminal entry points

The MT4 and MT5 customer pages open an in-site browser session: clicking
"Open MT4/MT5 session" mounts the broker-hosted WebTerminal inside the page
(`src/components/MetaTraderTerminalPanel.tsx`, embedded in an iframe) so the
customer stays on AxiTrades and signs in with their MT account number, trading
server and trading password inside MetaTrader itself. AxiTrades does not
collect MetaTrader credentials — there is intentionally no credential form on
AxiTrades pages.

The terminal URL can be configured at runtime with the server env vars
`MT4_WEB_TERMINAL_URL` / `MT5_WEB_TERMINAL_URL` (served by the public
`GET /api/metatrader/terminal-config` endpoint; preferred when set, HTTPS
validated server-side) or, as a fallback, with the Vite build-time variables
`VITE_MT4_WEB_TERMINAL_URL` and `VITE_MT5_WEB_TERMINAL_URL`. Each value must
be the broker's official HTTPS WebTerminal URL for the corresponding platform;
the UI validates HTTPS (`resolveWebTerminalUrl`) and fails closed — the panel
shows setup guidance instead of embedding anything — when no URL is
configured. An "Open in new tab" escape hatch is always shown next to the
embedded terminal, because some brokers block framing (the iframe then stays
blank). Do not set either variable to a generic MetaQuotes demo terminal for
live accounts. The broker must confirm the terminal supports its own server
and customer account types. The variables are declared as Dockerfile build
args (`VITE_MT4_WEB_TERMINAL_URL`/`VITE_MT5_WEB_TERMINAL_URL` in `Dockerfile`)
and registered as `sync: false` env vars in `render.yaml`; configure them in
the Render dashboard and trigger a new deployment only after the URLs are
verified. Closing the panel only ends the embedded view — it does not log the
customer out of the broker terminal itself.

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

## Addendum — Axi AI Trader linking model (separate from managed provisioning)

The invariants above govern the **managed-account** model (partner-broker
issued logins, provider registry). A second, optional model now exists —
see `docs/AI-TRADER.md`: customers may **link their own** MT4/MT5 account
through MetaApi for automated trading. In that flow the customer explicitly
authorizes automated trading and supplies their broker credentials, which
are encrypted at rest (AES-256-GCM), never exposed via API, and only ever
sent to MetaApi. Administrators cannot grant that authorization, set risk
beyond hard caps, or enable execution without the customer grant plus the
env execution gate. The managed model's invariants are unchanged.
