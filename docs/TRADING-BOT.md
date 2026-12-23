# AxiTrades trading bot

## What it is

A per-customer automated trader built into AxiTrades (Trading menu →
**Trading bot**). It evaluates a chosen strategy against live server quotes
and, when the signal fires and every risk cap allows it, opens a market order
with a mandatory stop loss and take profit.

Execution honesty notes:

- Orders go through the **same server-side placement path as manual terminal
  orders** (`placeTradeOrder` in `server/tradeControlPlane.ts`): account
  gates, margin checks, quote freshness, fills at the server quote, audit
  logging (`source: "bot"`). There is no separate or simulated order book.
- This is AxiTrades' internal quote engine — **not MetaTrader execution**.
  Customers who want MT4/MT5 use the Platforms MT sessions or their own EA on
  a VPS. The bot page says this plainly.
- Automated strategies can lose money. Nothing here promises profit.

## Configuration model

One stored config per customer (`axi_trading_bot_configs`), edited in the
Trading Bot page or via `POST /api/bot/config`:

| Field | Meaning | Safeguards |
|---|---|---|
| `mode` | `demo` (settles vs demo balance) or `live` (real internal balance) | Live requires `allow_trading` and non-restricted risk status, checked again at execution |
| `strategy` | `momentum` or `mean_reversion` | See below |
| `symbol` | One instrument | Normalised; quote must exist |
| `volume` | Lots per trade | 0.01–1.0 (bot cap, far below the manual 200 max) |
| `leverage` | Account leverage | Same allow-list as manual orders |
| `moveThresholdPct` | Signal threshold in % | 0.01–5 |
| `stopLossPct` / `takeProfitPct` | SL/TP distance from fill price | **Mandatory** on every bot order (0.05–10% / 0.05–20%); closed by the existing trade engine |
| `maxOpenPositions` | Cap on concurrent open positions in the bot's mode | 1–5 |
| `maxTradesPerDay` | Cap on bot orders placed per day | 1–50 |
| `cooldownMinutes` | Minimum gap after a bot order | 0–1440 |

Out-of-range values are **rejected** (400), never silently clamped into a trade.

## Strategies (v1)

Both strategies judge the current quote against **observed price samples**
the server records for the configured symbol (15-minute window, evaluated on
each scheduler tick and each manual "Run one check now"):

- **Momentum** — needs a reference sample at least 20 seconds old. If price
  has risen ≥ threshold % vs the reference → BUY; fallen ≥ threshold % → SELL.
- **Mean reversion** — needs ≥5 samples. If price is ≥ threshold % above the
  sample average → SELL; ≥ threshold % below → BUY.

Every evaluation — trades and skips alike — is written to
`axi_trading_bot_decisions` with the human-readable reason, and is visible in
the bot page's "Recent bot decisions" list. Caps are checked after the signal:
max open positions, daily trade cap, cooldown, and no pyramiding (no second
bot position in the same symbol+side while one is open).

## Running it

- A server scheduler evaluates every enabled bot about every
  `TRADING_BOT_POLL_SECONDS` (default 60, clamped 15–600), so bots keep
  running with no browser open. `POST /api/bot/run` runs one immediate check
  for the signed-in customer (used by the page's "Run one check now").
- `TRADING_BOT_KILL_SWITCH=true` stops **all** bot evaluation immediately
  (scheduler no-ops; runs return a skip decision with that reason). Open
  positions keep their SL/TP and still close via the trade engine.
- Demo mode may fill on the last known price when markets are closed (same
  rule as manual demo orders); live mode refuses stale quotes.

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/bot/config` | customer | Config + status summary + recent decisions |
| `POST /api/bot/config` | customer | Create/update config (partial merges over existing) |
| `POST /api/bot/run` | customer | Run one evaluation now; returns decision + execution result |

Without PostgreSQL all three fail closed with 503 and place nothing.

## Legacy admin bot settings

The older `adminBotConfig.json` / `adminTradingBotSettings.json` stores
(`GET/POST /api/admin/bot-config`, `/api/admin/trading-bot-settings` in
`server.ts`) predate this module and do not drive any execution — they only
persist admin-edited labels. The kill switch above
(`TRADING_BOT_KILL_SWITCH`) is the operational stop for the real bot.
