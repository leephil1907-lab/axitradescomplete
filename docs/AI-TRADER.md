# Axi AI Trader — audit, architecture and roadmap

Centralized, administrator-controlled automated trading over customer-linked
MT4/MT5 accounts (via MetaApi), with **customer-only authorization**: an
administrator manages strategies, risk limits and suspensions, but can never
silently enable trading on a customer's account.

Status: **Stages 1–2 delivered** (cloud connection layer + control surfaces),
everything fail-closed until MetaApi credentials exist. Live execution stays
disabled in every environment until the gate in §5 passes.

## 1. Audit — plan requirement vs. repository state

| Plan item | Pre-existing state | Now |
| --- | --- | --- |
| MT4/MT5 cloud connection (MetaApi) | Read-only web-terminal embed + an unused provider-registry interface for *managed* accounts (explicitly forbade customer passwords) | New `server/aiTrader/metaApiProvider.ts`: verified Provisioning API (create/deploy/undeploy/delete, 201/202 semantics, `auth-token` + `transaction-id`) and client REST API (regional host discovery, `account-information`, `positions`, `trade`). Fail-closed `UnconfiguredMetaApiProvider` when no token. |
| Customer authorization | None (partner-broker model only) | `ai_bot_permissions` — created **only** by the customer's own link action (`POST /api/ai-trader/accounts`) or revoked by the customer. No admin endpoint can grant it (tested). |
| Credential security | n/a | AES-256-GCM at rest (`AI_TRADER_ENCRYPTION_KEY`), masked logins in every API response, secrets never logged or returned. Linking refuses to store anything without a key. |
| Strategy administration | Per-customer bot strategies (internal engine) | `ai_bot_strategies` with versions: admin publishes (new version starts **disabled**), enables/disables the active version. Three plan strategies seeded as disabled v1s. |
| Risk management | Internal-bot risk gates (risk %, daily loss, drawdown) | `ai_bot_risk_profiles` (global + per-customer) with plan defaults (0.5% / 2% / 5% / 3) and **hard caps even admins cannot exceed** (2% / 5% / 10% / 5), enforced in `validateRiskProfile`. |
| Execution idempotency | `client_order_id` dedupe (internal engine) | `ai_bot_orders.execution_id` UNIQUE; intent is recorded before the provider call and retries return the existing record — no duplicate orders on reconnect/retry. |
| Admin dashboard | Separate admin console (payments, KYC, funding…) | New **AI Trader** section: connected accounts (suspend/resume), strategies, risk limits, audit log. |
| Customer interface | Trading Bot page (internal engine) | New **Axi AI Trader panel** on the Trading Bot page: link/disconnect MT4/MT5, live snapshot, authorization + revoke, read-only risk/strategy view. |
| Signals / positions / performance tables | Internal bot has decisions + trades | `ai_bot_signals` + `ai_bot_orders` + `ai_bot_events` created. `ai_bot_positions`/`ai_bot_performance` deliberately deferred to Stage 8 (derived from provider sync + orders; creating unused tables would be dead schema). |
| Independent engine service | Engines run in-process (web service) | Unchanged for now — see §6 deviation note. |

## 2. Architecture (as built)

```
Trading Bot page ──customer──▶ /api/ai-trader/* ──▶ aiTraderControlPlane ──▶ ai_bot_* (PostgreSQL)
Admin console    ──admin─────▶ /api/admin/ai-trader/*        │
                                                              ▼
                                          MetaApiProvider ──▶ Provisioning API (accounts)
                                                        └─▶ Client REST API (info/positions/trade)
```

- `server/aiTrader/metaApiProvider.ts` — MetaApi adapter. All paths verified
  against the official JS SDK (v29) and provisioning docs. Trading uses the
  documented REST `POST .../trade` with SDK-verified payloads
  (`ORDER_TYPE_BUY/SELL`, `symbol`, `volume`, `stopLoss`, `takeProfit`).
  MetaApi recommends WebSocket streaming for lowest-latency automation;
  REST is used here for link/monitor/test-order operations. Streaming sync
  is a Stage 3+ upgrade, not a blocker for correctness.
- `server/aiTraderControlPlane.ts` — schema (`ensureSchema`, idempotent),
  AES-GCM credential vault, customer endpoints, admin endpoints, the pure
  `evaluateExecutionGate`, the guarded demo test-order harness, and the
  Stage 3 signal cycle (`runSignalCycle` + scheduler).
- `server/aiTrader/sampleStore.ts` — dense in-memory sample store (45-minute
  window, ≤1500/symbol). Fed by the 2-second quote loop in root `server.ts`
  (`recordObservedMarketHistory`): only real positive prints, unchanged prices
  skipped, timestamp collisions updated. The internal bot's ~1/minute store is
  too sparse for a 200-period EMA, hence this separate store.
- `server/aiTrader/signalEngine.ts` — pure, deterministic Stage 3 evaluators.
  No OHLC candle feed exists in this codebase, so strategies map honestly onto
  sample windows: EMA stack + MACD confirmation (trend), prior-extremes
  breakout with false-breakout filter and tick-activity confirmation
  (breakout), Wilder-RSI swing divergence with momentum + volatility filters
  (reversal). ATR is a mean-absolute-move proxy (no true range without OHLC).
  `reconcileSignals` rejects opposing signals per symbol and anything below
  the confidence floor before persistence to `ai_bot_signals`
  (`approved`/`rejected`, with confidence + suggested SL/TP). Signals are
  advisory only — no order is placed at this stage.
- `server/aiTrader/riskEngine.ts` — pure Stage 4 gate + sizing (see roadmap).
  Wired into execution after a fresh Stage 8 sync so balance/positions/
  daily-loss/drawdown inputs are minutes-old at most.
- `server/aiTrader/backtest.ts` — sample-replay backtester (Stage 10 code-side):
  real evaluators + reconciliation, SL-first ambiguity rule, R-multiple
  accounting with optional flat per-trade cost. Honest limits in every result.
- Execution (Stage 5) lives in the control plane (`runExecutionCycle`):
  approved, fresh signals fan out to every connected, customer-authorized
  account. Demo accounts are eligible when execution is enabled; live accounts
  additionally require `AI_TRADER_LIVE_EXECUTION_ENABLED=true` (independent of
  the general execution and strategy scheduler flags). The Render default is
  false and the customer must still explicitly authorize their own account. each attempt is recorded in `ai_bot_orders` under a
  deterministic idempotency key, then submitted via `placeMarketOrder`.
- UI: `src/components/AiTraderPanel.tsx` (customer: signals, orders,
  performance), `admin-console/src/AiTraderAdminPanel.tsx` (admin: signals,
  execution/sync runs, orders, performance, backtest).

## 3. Endpoints

Customer (`requireAuth`):
- `GET /api/ai-trader/status` — provider/encryption/execution state, masked accounts, permissions, effective risk profile, active strategies.
- `POST /api/ai-trader/accounts` — link + authorize (the only grant path). Body: `{platform, server, login, password, accountType}`.
- `POST /api/ai-trader/accounts/:id/refresh` — resume async MetaApi creation (same transaction id) / re-read connection status.
- `POST /api/ai-trader/accounts/:id/disconnect` — undeploy cloud terminal (permission retained until revoked).
- `POST /api/ai-trader/revoke` — revoke platform authorization + disconnect its terminals.
- `GET /api/ai-trader/accounts/:id/snapshot` — live balance/equity/margin + open positions from MetaApi.
- `POST /api/ai-trader/accounts/:id/demo-order` — Stage-5 harness: demo accounts only, full gate, idempotent via `executionId`. Body: `{symbol, side, volume ≤1, stopLoss, takeProfit, executionId}` (SL/TP mandatory).
- `GET /api/ai-trader/signals?limit=&status=` — latest persisted strategy signals (Stage 3, read-only).
- `GET /api/ai-trader/orders?limit=` — the customer's strategy orders incl. blocked attempts with reasons (Stage 5).
- `GET /api/ai-trader/performance` — last-30-days daily performance rows + open positions (Stage 8).

Administrator (`requireAdmin`):
- `GET /api/admin/ai-trader/accounts` (+ provider/execution state)
- `POST /api/admin/ai-trader/accounts/:id/suspend|resume` — suspension blocks execution; resume requires a customer refresh; **neither touches the permission grant**.
- `GET/POST /api/admin/ai-trader/strategies`, `POST .../strategies/:key/enabled`
- `GET /api/admin/ai-trader/risk-profile`, `PUT .../risk-profile/global`, `PUT .../risk-profile/user/:userId` (hard-capped)
- `GET /api/admin/ai-trader/signals?limit=&status=` — latest persisted signals
- `POST /api/admin/ai-trader/signals/run` — run one signal cycle now (audited); the scheduler also runs automatically (`AI_TRADER_SIGNAL_*` env, see `.env.example`)
- `GET /api/admin/ai-trader/orders?limit=&accountId=&status=`, `GET /api/admin/ai-trader/performance?limit=`
- `POST /api/admin/ai-trader/execution/run` — run one execution cycle now (audited; needs `AI_TRADER_EXECUTION_ENABLED=true`)
- `POST /api/admin/ai-trader/sync/run` — sync all connected accounts now (audited)
- `POST /api/admin/ai-trader/backtest` — `{symbol, strategyKey?, samples?, minConfidence?, costPerTradeR?, initialBalance?, riskPerTradePct?}`; without `samples` it replays the stored ~45-minute window
- `GET /api/admin/ai-trader/audit-log`

Every mutation writes `ai_bot_audit_logs`; connection lifecycle writes `ai_bot_events`.

## 4. Execution gate (all layers must pass)

`evaluateExecutionGate` blocks with named reasons when any of these fail:
`provider_not_configured` → `execution_disabled` (env) → `kill_switch` (env) →
`not_authorized` (customer permission) → `account_suspended` / `account_not_connected` →
`live_account_blocked_by_demo_only` → `strategy_disabled`.

## 5. Operator checklist (to activate Stage 1 for real)

1. Create a [MetaApi account](https://app.metaapi.cloud) and API access token (paid plans scale with connected accounts; one account is free-tier eligible). Never put the token in the frontend or Git.
2. In Render set: `METAAPI_TOKEN`, `AI_TRADER_ENCRYPTION_KEY` (`openssl rand -hex 32`), optionally `METAAPI_REGION`.
3. Link a **demo** MT4/MT5 account from Trading Bot → Axi AI Trader (or via API). Confirm status reaches `connected` (MetaApi broker detection can return 202 — press Refresh after ~60s).
4. Set `AI_TRADER_EXECUTION_ENABLED=true` only for the demo-order test: `POST /api/ai-trader/accounts/:id/demo-order` with a unique `executionId`; verify the order in the MT terminal and that a retry with the same `executionId` returns `duplicate:true` without a second order.
5. Only after backtesting + demo forward tests (Stage 10 criteria) enable execution for live accounts.
6. **Strategy execution on demo (Stage 5):** enable a strategy (Admin → AI Trader), confirm signals appear (Admin → Strategy signals), then set `AI_TRADER_EXECUTION_ENABLED=true` and press **Run execution** (or set `AI_TRADER_STRATEGY_EXECUTION_ENABLED=true` for scheduler-driven execution). Verify exactly one order per signal+account in Strategy orders, and that a second run reports duplicates without new trades. Test the kill switch (`AI_TRADER_KILL_SWITCH=true`) halts the next cycle with reason `kill_switch_active`.
7. **Backtest before trusting any strategy (Stage 10):** Admin → Backtest with supplied historical samples (≥ several hundred), include a realistic `costPerTradeR` (e.g. 0.05–0.15). A 45-minute stored window is a smoke test only. Run out-of-sample data the strategy never saw during tuning.
8. **Sizing check:** confirm `AI_TRADER_PIP_VALUE_USD` against your broker's contract spec per symbol (gold/indices differ from FX majors) before any live consideration.

## 6. Deviations from the plan, honestly

- **In-process vs separate service:** the plan draws the trading engine as an independent service. The current build runs in the existing Render web process (lazy schema init, like the internal bot). The provider/gate/schema boundaries are drawn so the signal engine can be extracted later without API changes; the existing internal bot scheduler stays the reference for that extraction.
- **REST vs WebSocket:** MetaApi recommends WebSocket sync for automation. Stage 1–2 use REST (verified, sufficient for link/monitor/demo orders). Stage 3's signal engine consumes the existing live quote feed (dense samples via `sampleStore`) rather than MetaApi tick streaming; per-account tick sync can replace/augment that feed later without changing evaluator interfaces.
- **Sample-based indicators:** without an OHLC candle feed, ATR is a mean-absolute-move proxy and "multi-timeframe" alignment is an EMA stack over sample windows. This is documented in `signalEngine.ts` and must be revisited if a real candle feed is added — do not silently treat proxies as broker-candle values.
- **`ai_bot_positions` / `ai_bot_performance`:** deferred to Stage 8; positions are read live from MetaApi today, performance derived from `ai_bot_orders` + provider history once the sync job exists.

## 7. Roadmap (plan stages × completion tests)

| Stage | Status | Next action |
| --- | --- | --- |
| 1. MT4/MT5 cloud connection | **Built** (pending live token test) | §5 steps 1–3 with a demo account |
| 2. Authorization + admin/customer surfaces | **Built** | — |
| 3. Strategy engine (Trend / Breakout / Reversal) | **Built (v1)** | Evaluators + reconciliation + `ai_bot_signals` persistence + scheduler/manual run + customer/admin surfaces done |
| 4. Risk engine | **Built (v1)** | `server/aiTrader/riskEngine.ts`: mandatory SL/TP side checks, balance-based sizing (risk % ÷ stop distance, rounded DOWN to step, capped), max-positions / daily-loss / drawdown hard blocks with no auto-recovery. Sizing assumes $10/pip/lot (`AI_TRADER_PIP_VALUE_USD`) — verify vs broker contract spec before live |
| 5. Execution engine | **Built (v1)** | Approved signals → per-customer orders through gate + risk engine + local idempotency (`sigexec_<signal>_<account>`), demo accounts only. Scheduler path additionally needs `AI_TRADER_STRATEGY_EXECUTION_ENABLED=true`; manual admin run needs `AI_TRADER_EXECUTION_ENABLED=true`. Blocked attempts are recorded with reasons |
| 6. Admin dashboard | **Built (v1)** | + signals/execution runs, orders, performance, sync, backtest controls |
| 7. Customer dashboard | **Built (v1)** | + latest signals, strategy orders, synced performance |
| 8. Performance engine | **Built (v1)** | Sync job → `ai_bot_positions` (open upsert; closed from `history-deals/position/{id}` profit sum, else last snapshot labelled) + `ai_bot_performance` daily rows (balance/equity, day-start, realized/floating, peak equity, drawdown, trade counts) |
| 9. Security & recovery | Tests built | Duplicate-execution, kill-switch halt, env-gate refusal, daily-loss/max-position blocks, fail-closed endpoints all covered by automated tests. Remaining: chaos tests against a real demo terminal (operator) |
| 10. Production release | **Code-side built; operator gates remain** | Backtest harness (`server/aiTrader/backtest.ts`, sample-based, cost-in-R option) + admin endpoint. Still required before live: out-of-sample runs, demo forward test on a real MetaApi demo account, reconciliation drill, emergency-stop drill with real credentials. **Live execution stays off** — no env default enables it |


## Live execution release gate

The MetaTrader AI Trader has an independent live-account gate:

- `AI_TRADER_EXECUTION_ENABLED=true` enables the execution service.
- `AI_TRADER_STRATEGY_EXECUTION_ENABLED=true` enables scheduled strategy execution.
- `AI_TRADER_LIVE_EXECUTION_ENABLED=true` permits live-account rows through the account-type gate; it is false in `render.yaml` by default.
- `AI_TRADER_KILL_SWITCH=true` blocks execution regardless of the other flags.

This flag does not create broker accounts, authenticate an invalid login, or prove the broker account is live. Before changing it in production, verify the linked account's server/login against the broker, confirm MetaApi reports a healthy deployed connection and trading permission, test on demo, verify provider-sourced account type and symbol specifications, and complete controlled acceptance testing. The separate AxiTrades internal-ledger Trading Bot has its own `TRADING_BOT_LIVE_EXECUTION_ENABLED` gate and does not route orders to MetaTrader.
