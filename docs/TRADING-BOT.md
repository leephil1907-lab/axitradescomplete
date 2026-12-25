# AxiTrades trading bot

## What it is

A per-customer automated trader built into AxiTrades (Trading menu →
**Trading bot**). It evaluates a chosen strategy against live server quotes
and, when the signal fires and every risk check allows it, opens a market
order with a mandatory stop loss and take profit.

Execution honesty notes:

- Orders go through the **same server-side placement path as manual terminal
  orders** (`placeTradeOrder` in `server/tradeControlPlane.ts`): account
  gates, margin checks, quote freshness, fills at the server quote, audit
  logging (`source: "bot"`). There is no separate or simulated order book.
- This is AxiTrades' internal quote engine — **not MetaTrader execution**.
  Customers who want MT4/MT5 use the Platforms MT sessions or their own EA on
  a VPS. The bot page says this plainly.
- Automated strategies can lose money. Nothing here promises profit.

## How execution works (and how it maps to a ccxt-style engine)

A classic exchange bot is usually three layers: a **risk manager** that can
veto any order, an **execution engine** that gets the order filled safely
(precision rounding, slippage-capped limit orders, typed retries, fill
polling, partial-fill handling), and a **session loop** that turns signals
into position management. AxiTrades maps onto that split like this:

| Layer | ccxt/exchange version | AxiTrades equivalent |
|---|---|---|
| Risk manager | `can_trade()` + `size()` before every order | `preSignalSkip` + `finalizeBotDecision` in `server/tradingBotControlPlane.ts`: kill switch, live-account gates, daily-loss limit, drawdown kill, position/daily/cooldown/pyramid caps, risk-% sizing. The strategy cannot override it. |
| Slippage protection | Limit order at reference + max slip (0.2%) | Fill at the **server quote** (the client cannot choose its price), and live orders are **rejected on a stale quote** (409) instead of filling at an old price. Demo may use the last known price, same rule as manual demo orders. |
| Idempotency / retries | Client order ID (`newClientOrderId`) so a timeout-retry cannot double-place | `clientOrderId` in `placeTradeOrder`: a retried request with the same key returns the original position (`duplicate: true`) under the account row lock, backed by a unique partial index. Bot orders use deterministic window-keyed IDs, so a retried/overlapping bot run cannot duplicate a trade. |
| Fill handling | Poll for fill; partial fills returned and stops sized to actual quantity | Internal ledger fills **fully at the server quote** or parks LIMIT/STOP orders as `PENDING` until the engine fills them — there are no partial fills to mis-size. The executed position row is authoritative. |
| Stops / exits | Bot-checked stops on candle close (gap: dies with the bot) | **Resting server-side SL/TP** enforced by the trade engine pass every 30s, independent of the bot process. The bot may additionally *trail* (only tighten) its own stops while it runs. |
| Kill switch | Risk manager closes everything on trigger | `TRADING_BOT_KILL_SWITCH=true` stops all bot evaluation immediately; the per-customer drawdown guard auto-disables one bot. Open positions keep SL/TP and still close via the engine. |
| Paper mode | Simulated fill at reference + 0.05% | **Demo mode**: same engine, settles only against `demo_balance`, never real money or the real ledger. |
| Costs | Taker fees both sides + slippage | No taker fee on the internal book; held positions accrue daily swap (same model as manual spot positions). |

Known differences to keep in mind: there is no external exchange order book
behind the bot (fills are internal at the server quote), no partial fills,
and signals are judged on **observed price samples** (~1/minute, 15-minute
window), not exchange candles — so strategies are trend/momentum heuristics
over sampled prices, and should be paper-traded in demo mode first.

## Configuration model

One stored config per customer (`axi_trading_bot_configs`), edited in the
Trading Bot page or via `POST /api/bot/config`:

| Field | Meaning | Safeguards |
|---|---|---|
| `mode` | `demo` (settles vs demo balance) or `live` (real internal balance) | Live requires `allow_trading` and non-restricted risk status, checked again at execution |
| `strategy` | `momentum`, `mean_reversion`, `ema_trend`, `donchian`, `swing_breakout`, `webhook` | See below |
| `symbol` | One instrument | Normalised; quote must exist |
| `volume` | Lots per trade (fixed-volume mode) | 0.01–1.0 (bot cap, far below the manual 200 max) |
| `leverage` | Account leverage | Same allow-list as manual orders |
| `moveThresholdPct` | Signal threshold in % (EMA separation for `ema_trend`) | 0.01–5 |
| `stopLossPct` / `takeProfitPct` | SL/TP distance from fill price | **Mandatory** on every bot order (0.05–10% / 0.05–20%); enforced server-side by the trade engine |
| `maxOpenPositions` | Cap on concurrent open positions in the bot's mode | 1–5 |
| `maxTradesPerDay` | Cap on bot orders placed per day | 1–50 |
| `cooldownMinutes` | Minimum gap after a bot order | 0–1440 |
| `riskPerTradePct` | % of balance risked per trade; converts to lots via stop distance | 0 = fixed-volume mode; otherwise 0–5, floored to 0.01 lots, capped at 1.0; below-minimum sizes are skipped, never rounded up into risk |
| `maxDailyLossPct` | Stop entries for the day after this % of balance lost today (realised bot PnL) | 0–20 (0 = off) |
| `maxDrawdownPct` | Auto-disable the bot this % below its peak balance | 0–50 (0 = off); peak is persisted so the guard survives restarts |
| `trailingStopPct` | Trail the stop this % behind price on bot-opened positions | 0–10 (0 = off); only ever tightens; engine still enforces stops if the bot stops |

Out-of-range values are **rejected** (400), never silently clamped into a trade.

## Risk manager order of checks

Every entry path (built-in strategies and webhooks) runs the same gauntlet:

1. **Administrator kill switch** (`TRADING_BOT_KILL_SWITCH`) → skip.
2. **Bot enabled?** → skip if stopped.
3. **Live-account gates** (live mode only): account exists, `allow_trading`,
   risk status not `RESTRICTED`.
4. **Drawdown kill switch**: balance ≤ peak × (1 − maxDrawdownPct) → skip and
   **persist `enabled=false`** (the customer re-enables manually).
5. **Daily loss limit**: today's realised bot PnL ≤ −maxDailyLossPct% of
   balance → skip.
6. **Quote**: exists and, in live mode, not stale.
7. **Signal** (strategy-specific; webhook uses the alert's side).
8. **Caps**: max open positions, daily trade count, cooldown, no same
   symbol+side pyramiding.
9. **Sizing**: fixed `volume`, or risk-% of balance ÷ (stop distance ×
   contract size), floored to the 0.01 lot step and capped at 1 lot.
10. **Execution** via `placeTradeOrder` with a window-keyed `clientOrderId`.

Trailing, when enabled, runs before evaluation on each run: for the bot's own
open positions in the configured symbol it moves the stop only toward profit
and logs a `trail` decision (plus a `BOT_TRAILING_STOP` audit entry).

## Strategies (v2)

Built-in strategies judge the current quote against **observed price samples**
the server records for the configured symbol (15-minute window, evaluated on
each scheduler tick and each manual "Run one check now"):

- **Momentum** — needs a reference sample at least 20 seconds old. If price
  has risen ≥ threshold % vs the reference → BUY; fallen ≥ threshold % → SELL.
- **Mean reversion** — needs ≥5 samples. If price is ≥ threshold % above the
  sample average → SELL; ≥ threshold % below → BUY.
- **EMA trend** — needs ≥30 samples. EMA12 vs EMA26 over the samples: BUY on
  a fresh upward cross with price above the slow EMA, SELL on the mirror
  cross, and only when the EMAs are at least threshold % apart.
- **Donchian breakout** — needs ≥21 samples. BUY when price breaks above the
  prior 20-sample high; SELL when it breaks below the prior low.
- **Swing breakout (Scrap-style)** — Finds swing highs/lows in the observed
  prices and arms pending Buy Stop / Sell Stop orders just beyond the nearest
  *unbroken* levels (a small buffer past the level), each with SL/TP
  attached. Nothing opens until price trades through a level. On every pass
  the bracket is refreshed: legs whose levels the structure has moved away
  from are cancelled. Stopping the bot, hitting the daily trade limit, or
  reaching max open positions also cancels the bracket. Filled legs then
  behave like any bot position (engine-enforced SL/TP, optional trailing).
  The cooldown gates only *new* legs — a resting bracket is never disarmed
  by a refresh. Two settings shape it (modelled on the Scraper Gold EA's
  engines/profiles, fitted to this engine's sample-based structure
  detection — there are no H1/M15 candles here):
  - **Engines (`swingEngine`)** — how structure is detected:
    `A` short-term (wing-2 swings over the last 60 samples, ≥21 needed);
    `B` session breakout (like A over 120 samples, but only arms between
    01:15 and 22:15 UTC — the window is evaluated in UTC because this
    engine has no broker server time — and cancels resting legs outside
    the window); `C` medium swing (wing-3 over 200 samples, ≥27 needed);
    `D` major structure (wing-3 over 400 samples with a 1.5× entry buffer
    through the level).
  - **Profiles (`swingProfile`)** — how SL/TP scale off your configured
    percentages: `fixed_entry` (1×/1×), `classic` (SL 1×, TP 1.5× — the
    reference EA's main-signal profile), `adaptive` (SL 0.8×, TP 2×),
    `wide_exit` (SL 1.25×, TP 2.5×). Risk-% sizing uses the scaled stop
    distance, so profile choice also changes position size.
- **Webhook** — no self-signal. Entries arrive from external alerts
  (see below); the scheduler only trails stops for webhook bots.

A Supertrend strategy is deliberately **not** offered: it needs candle-based
ATR data the sample feed does not collect, and faking it from sparse samples
would mislead. Exits for all strategies are the configured SL/TP (plus
optional trailing) enforced by the trade engine — an opposite signal does not
force-close a position.

Every evaluation — trades and skips alike — is written to
`axi_trading_bot_decisions` with the human-readable reason, and is visible in
the bot page's "Recent bot decisions" list (webhook-mode "waiting" skips are
not logged on every scheduler pass; trailing moves are logged as `trail`).

## Webhook signals (TradingView-style alerts)

`POST /api/bot/webhook` accepts external alerts for accounts whose bot
strategy is `webhook`. Authentication is a shared server secret:
`TRADING_BOT_WEBHOOK_SECRET` (sent as `Authorization: Bearer <secret>` or the
`x-bot-secret` header). Unset secret → endpoint disabled (503). The signal
still passes **every** risk check above before any order — an alert can
request an ambush-free entry, it cannot bypass limits.

```json
{ "email": "customer@example.com", "side": "BUY", "symbol": "EURUSD" }
```

`symbol` is optional (defaults to the configured symbol); `clientOrderId` is
optional (defaults to the deterministic window key). Responses mirror
`/api/bot/run`: `{ success, decision, execution }`. Wrong secret → 401;
kill switch → 403; per-IP rate limit 30/min.

Operator note: the secret is global to the server, so treat it like an API
key — only issue it to customers you trust, and rotate it by changing the env
var. (A future per-customer token would tighten this further.)

## Running it

- A server scheduler evaluates every enabled bot about every
  `TRADING_BOT_POLL_SECONDS` (default 30, clamped 15–600), so bots keep
  running with no browser open. Strategy inputs are sampled from the live
  feed every ~2 seconds (the same observation stream the AI Trader signal
  store reads), so momentum/EMA/Donchian/swing structure is judged on dense
  prices, not on one sample per scheduler pass. `POST /api/bot/run` runs one immediate check
  for the signed-in customer (used by the page's "Run one check now").
- `TRADING_BOT_KILL_SWITCH=true` stops **all** bot evaluation immediately
  (scheduler no-ops; runs return a skip decision with that reason). Open
  positions keep their SL/TP and still close via the trade engine.
- `TRADING_BOT_LIVE_EXECUTION_ENABLED=true` is a separate operator release
  required before any bot can run in live mode. It defaults to off. Demo-mode
  bots can run while this gate is off; the customer must still explicitly
  enable their own bot. Do not enable the live gate until live execution has
  passed broker, risk, reconciliation and emergency-stop validation.
- Demo mode may fill on the last known price when markets are closed (same
  rule as manual demo orders); live mode refuses stale quotes.

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/bot/config` | customer | Config + status summary (incl. balance, peak, today's bot PnL) + recent decisions |
| `POST /api/bot/config` | customer | Create/update config (partial merges over existing) |
| `POST /api/bot/run` | customer | Run one evaluation now; returns decision + execution result |
| `POST /api/bot/webhook` | secret header | External BUY/SELL signal for webhook-strategy accounts |

Without PostgreSQL the customer routes fail closed with 503 and place nothing.

## Legacy admin bot settings

The older `adminBotConfig.json` / `adminTradingBotSettings.json` stores
(`GET/POST /api/admin/bot-config`, `/api/admin/trading-bot-settings` in
`server.ts`) predate this module and do not drive any execution — they only
persist admin-edited labels. The kill switch above
(`TRADING_BOT_KILL_SWITCH`) is the operational stop for the real bot.
