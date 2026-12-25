import type { Express, Request } from 'express';
import { sendAxiBrandedEmail } from '../emailService';
import { requireAdmin, requireAuth } from './adminAuth';
import crypto from 'node:crypto';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import { contractSizeFor as catalogueContractSizeFor } from '../src/lib/market';
import { normalizeMarketSymbol } from '../src/data/marketSymbols';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: postgresSsl(), max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  return pool;
}

function actor(req: Request) { return String((req as any).adminEmail || 'system'); }

/**
 * Contract size per instrument. The server and terminal both read the same
 * catalogue specification; the browser cannot dictate a different notional.
 */
export function contractSizeFor(symbol: string): number {
  return catalogueContractSizeFor(normalizeMarketSymbol(symbol));
}

/** Signed P&L in account currency for a closed or open position. */
export function positionPnl(side: string, openPrice: number, markPrice: number, volume: number, contractSize: number): number {
  const diff = String(side).toUpperCase() === 'SELL' ? openPrice - markPrice : markPrice - openPrice;
  return diff * volume * contractSize;
}

export type QuoteLookup = (symbol: string) => { price?: number; stale?: boolean; status?: string } | undefined;

/**
 * Overnight swap, the cost or credit of holding a spot position past the daily
 * rollover. Expressed as a fraction of notional per day; crypto spot pays the
 * carry, FX pairs are quoted as a small negative, and metals sit in between.
 * A SELL position receives the inverse of a BUY.
 */
export function swapRateFor(symbol: string, side: string): number {
  const s = String(symbol || '').toUpperCase();
  const base = s.includes('BTC') || s.includes('ETH') ? 0.00035
    : s.includes('XAU') || s.includes('XAG') ? -0.00018
    : s.includes('US30') || s.includes('SPX') || s.includes('NAS') ? -0.00025
    : -0.00012;
  return String(side).toUpperCase() === 'SELL' ? -base : base;
}

/** Swap owed for a position held between two instants. */
export function swapAccruedFor(symbol: string, side: string, notional: number, openedAt: Date, now: Date): number {
  const ms = Math.max(0, now.getTime() - openedAt.getTime());
  const days = ms / 86400000;
  if (days <= 0) return 0;
  return Number((notional * swapRateFor(symbol, side) * days).toFixed(2));
}

/**
 * Whether the live price has reached a position's stop loss or take profit.
 * BUY: stops are below the market, targets above. SELL is the mirror image.
 * Returns the trigger level that fired, or null.
 */
export function triggeredExit(
  side: string,
  markPrice: number,
  stopLoss: number | null,
  takeProfit: number | null
): { price: number; reason: 'stop_loss' | 'take_profit' } | null {
  const isBuy = String(side).toUpperCase() === 'BUY';
  if (stopLoss !== null && Number.isFinite(stopLoss)) {
    if (isBuy && markPrice <= stopLoss) return { price: stopLoss, reason: 'stop_loss' };
    if (!isBuy && markPrice >= stopLoss) return { price: stopLoss, reason: 'stop_loss' };
  }
  if (takeProfit !== null && Number.isFinite(takeProfit)) {
    if (isBuy && markPrice >= takeProfit) return { price: takeProfit, reason: 'take_profit' };
    if (!isBuy && markPrice <= takeProfit) return { price: takeProfit, reason: 'take_profit' };
  }
  return null;
}

/**
 * A limit order fills only when the market reaches the trader's price: a BUY
 * limit needs the market at or below it, a SELL limit at or above it.
 */
export function limitIsFillable(side: string, limitPrice: number, markPrice: number): boolean {
  return String(side).toUpperCase() === 'BUY' ? markPrice <= limitPrice : markPrice >= limitPrice;
}

/**
 * A stop order becomes marketable only after price trades through its trigger:
 * BUY stops above the current market, SELL stops below it. This is deliberately
 * separate from limitIsFillable — using the limit predicate for a STOP would
 * turn a stop into an immediate or inverted order.
 */
export function stopIsFillable(side: string, stopPrice: number, markPrice: number): boolean {
  return String(side).toUpperCase() === 'BUY' ? markPrice >= stopPrice : markPrice <= stopPrice;
}

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const d = db();
    if (!d) return;
    await d.query(`
      CREATE TABLE IF NOT EXISTS axi_trade_positions(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_email TEXT NOT NULL DEFAULT '',
        symbol TEXT NOT NULL,
        side TEXT NOT NULL,
        volume NUMERIC(18,8) NOT NULL,
        open_price NUMERIC(20,8) NOT NULL,
        close_price NUMERIC(20,8),
        stop_loss NUMERIC(20,8),
        take_profit NUMERIC(20,8),
        leverage INTEGER NOT NULL DEFAULT 100,
        contract_size NUMERIC(20,8) NOT NULL,
        margin_used NUMERIC(20,8) NOT NULL DEFAULT 0,
        realized_pnl NUMERIC(20,8),
        status TEXT NOT NULL DEFAULT 'OPEN',
        closed_by TEXT,
        opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ
      );
      -- Spot model: positions carry an expiry, an entry order type and the swap
      -- accrued against them, so a held position behaves like a spot contract
      -- rather than an indefinite CFD.
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS order_type TEXT NOT NULL DEFAULT 'MARKET';
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS swap_accrued NUMERIC(20,8) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS swap_rate NUMERIC(20,10) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
      -- Demo positions live in the same table behind a flag. They are priced by
      -- the same engine and settled against axi_users.demo_balance, never the
      -- real balance, so a demo trade can never move customer money.
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
      -- Provenance + idempotency (bot v2): source tags bot-opened positions so
      -- the bot's risk manager can attribute PnL/fees to itself, and
      -- client_order_id lets a retried request return the original position
      -- instead of placing a duplicate (the timeout-retry hazard).
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'terminal';
      ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS client_order_id TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS axi_trade_client_order_idx ON axi_trade_positions(user_id, client_order_id) WHERE client_order_id IS NOT NULL;
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS demo_granted BOOLEAN NOT NULL DEFAULT FALSE;
      CREATE INDEX IF NOT EXISTS axi_trade_user_idx ON axi_trade_positions(user_id, opened_at DESC);
      CREATE INDEX IF NOT EXISTS axi_trade_open_idx ON axi_trade_positions(status, opened_at DESC);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

const MAX_VOLUME = 200;
/** Must match DEMO_START_BALANCE in customerAuth. */
const DEMO_START_BALANCE = 100000;
export const ALLOWED_LEVERAGE = new Set([1, 2, 5, 10, 20, 30, 50, 100, 200, 300, 400, 500]);

function shape(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    symbol: row.symbol,
    side: row.side,
    volume: Number(row.volume || 0),
    openPrice: Number(row.open_price || 0),
    closePrice: row.close_price === null || row.close_price === undefined ? null : Number(row.close_price),
    stopLoss: row.stop_loss === null || row.stop_loss === undefined ? null : Number(row.stop_loss),
    takeProfit: row.take_profit === null || row.take_profit === undefined ? null : Number(row.take_profit),
    leverage: Number(row.leverage || 0),
    contractSize: Number(row.contract_size || 0),
    marginUsed: Number(row.margin_used || 0),
    realizedPnl: row.realized_pnl === null || row.realized_pnl === undefined ? null : Number(row.realized_pnl),
    status: row.status,
    orderType: row.order_type || 'MARKET',
    demo: Boolean(row.is_demo),
    source: row.source || 'terminal',
    clientOrderId: row.client_order_id || null,
    swapAccrued: Number(row.swap_accrued || 0),
    swapRate: Number(row.swap_rate || 0),
    expiresAt: row.expires_at || null,
    openedAt: row.opened_at,
    closedAt: row.closed_at
  };
}

function money(value: number, currency = 'USD') {
  const sign = value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(2)} ${currency}`;
}

export async function initTradeControlPlane() {
  if (!db()) return false;
  await ensureSchema();
  return true;
}

export interface PlaceTradeInput {
  userId: string;
  userEmail?: string;
  /** Session claims (allow_trading / risk_status) used for the fast pre-check. */
  userClaims?: { allow_trading?: boolean; risk_status?: string; [key: string]: unknown };
  demo: boolean;
  symbol: unknown;
  side: unknown;
  volume: unknown;
  leverage?: unknown;
  stopLoss?: unknown;
  takeProfit?: unknown;
  orderType?: unknown;
  limitPrice?: unknown;
  stopPrice?: unknown;
  /** Audit tag: 'terminal' for the order ticket, 'bot' for the trading bot. */
  source?: 'terminal' | 'bot';
  botStrategy?: string | null;
  /**
   * Caller-supplied idempotency key. When the same user submits the same key
   * again (e.g. a client retry after a timeout), the original position is
   * returned instead of a duplicate being placed.
   */
  clientOrderId?: string | null;
}

/** Sanitise a caller-supplied idempotency key; anything unusable becomes null (no dedupe). */
export function normalizeClientOrderId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 64);
  return trimmed.length >= 4 && /^[A-Za-z0-9:_-]+$/.test(trimmed) ? trimmed : null;
}

/**
 * Place an order (terminal order ticket and trading bot share this path).
 *
 * Every check that protects the account happens here, not in the caller:
 * trading permission, risk status, a fresh non-stale quote, a margin
 * requirement the balance can actually cover, and a sane volume/leverage.
 * The fill price is the server's quote, so a tampered client cannot choose
 * its own entry level.
 */
export async function placeTradeOrder(
  getQuote: QuoteLookup,
  input: PlaceTradeInput,
): Promise<{ status: number; body: any }> {
  const reply = (status: number, body: any) => ({ status, body });
  const d = db();
  if (!d) return reply(503, { success: false, error: 'Trading is unavailable. No position was opened.' });
  const user: any = { ...(input.userClaims || {}), uid: input.userId, email: input.userEmail };
  const isDemo = input.demo === true;
  if (!isDemo && (user.allow_trading === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED')) {
    return reply(403, { success: false, error: 'Trading is not enabled for this account.' });
  }
  const symbol = normalizeMarketSymbol(String(input.symbol || '').trim().slice(0, 24));
  const side = String(input.side || '').toUpperCase().trim();
  const volume = Number(input.volume);
  const leverage = Number(input.leverage || 100);
  const stopLoss = input.stopLoss === '' || input.stopLoss === null || input.stopLoss === undefined ? null : Number(input.stopLoss);
  const takeProfit = input.takeProfit === '' || input.takeProfit === null || input.takeProfit === undefined ? null : Number(input.takeProfit);
  const requestedOrderType = String(input.orderType || 'MARKET').toUpperCase();
  if (!['MARKET', 'LIMIT', 'STOP'].includes(requestedOrderType)) {
    return reply(400, { success: false, error: 'Order type must be MARKET, LIMIT or STOP.' });
  }
  const orderType = requestedOrderType;
  const orderLabel = orderType === 'STOP' ? 'stop' : 'limit';
  const rawLimit = input.limitPrice === '' || input.limitPrice === null || input.limitPrice === undefined ? null : Number(input.limitPrice);
  const rawStop = input.stopPrice === '' || input.stopPrice === null || input.stopPrice === undefined
    ? (input.limitPrice === '' || input.limitPrice === null || input.limitPrice === undefined ? null : Number(input.limitPrice))
    : Number(input.stopPrice);

  if (!symbol) return reply(400, { success: false, error: 'Select an instrument before placing an order.' });
  if (side !== 'BUY' && side !== 'SELL') return reply(400, { success: false, error: 'Order side must be BUY or SELL.' });
  if (!Number.isFinite(volume) || volume <= 0 || volume > MAX_VOLUME) return reply(400, { success: false, error: `Volume must be between 0 and ${MAX_VOLUME} lots.` });
  if (!ALLOWED_LEVERAGE.has(leverage)) return reply(400, { success: false, error: 'Unsupported leverage for this account.' });
  for (const [label, value] of [['Stop loss', stopLoss], ['Take profit', takeProfit]] as Array<[string, number | null]>) {
    if (value !== null && (!Number.isFinite(value) || value <= 0)) return reply(400, { success: false, error: `${label} must be a positive price.` });
  }

  const quote = getQuote(symbol);
  const markPrice = Number(quote?.price);
  if (!quote || !Number.isFinite(markPrice) || markPrice <= 0) return reply(409, { success: false, error: 'No live price is available for this instrument. No order was placed.' });
  // A live order needs a fresh price: filling on a closed market would be a
  // fill nobody could have got. A demo order may use the last known price so
  // a practice session still works at the weekend, when forex is shut.
  if (quote.stale && !isDemo) return reply(409, { success: false, error: 'The market feed for this instrument is stale. No order was placed.' });

  // LIMIT and STOP use different trigger predicates. A STOP is intentionally
  // parked unless price trades through its trigger; it must never fall back to
  // MARKET when the browser omits or mistypes its price.
  if (orderType === 'LIMIT') {
    if (rawLimit === null || !Number.isFinite(rawLimit) || rawLimit <= 0) {
      return reply(400, { success: false, error: 'A limit order needs a limit price.' });
    }
    if (String(side) === 'BUY' && rawLimit > markPrice * 1.5) return reply(400, { success: false, error: 'That limit is too far from the market.' });
    if (String(side) === 'SELL' && rawLimit < markPrice * 0.5) return reply(400, { success: false, error: 'That limit is too far from the market.' });
  }
  if (orderType === 'STOP') {
    if (rawStop === null || !Number.isFinite(rawStop) || rawStop <= 0) {
      return reply(400, { success: false, error: 'A stop order needs a stop price.' });
    }
    if (side === 'BUY' && rawStop <= markPrice) {
      return reply(400, { success: false, error: 'A BUY stop must be above the current market price.' });
    }
    if (side === 'SELL' && rawStop >= markPrice) {
      return reply(400, { success: false, error: 'A SELL stop must be below the current market price.' });
    }
  }
  const orderPrice = orderType === 'LIMIT' ? rawLimit : orderType === 'STOP' ? rawStop : null;
  const fillable = orderType === 'MARKET'
    || (orderType === 'LIMIT' && limitIsFillable(side, Number(rawLimit), markPrice))
    || (orderType === 'STOP' && stopIsFillable(side, Number(rawStop), markPrice));
  // An immediately marketable order fills at the server quote. A parked order
  // retains its trigger as open_price until the engine performs the fill.
  const price = orderType === 'MARKET' || fillable ? markPrice : Number(orderPrice);

  // Reject stops that are on the wrong side of the market — they would either
  // trigger instantly or never be reachable.
  if (stopLoss !== null && ((side === 'BUY' && stopLoss >= price) || (side === 'SELL' && stopLoss <= price))) {
    return reply(400, { success: false, error: 'Stop loss is on the wrong side of the current market price.' });
  }
  if (takeProfit !== null && ((side === 'BUY' && takeProfit <= price) || (side === 'SELL' && takeProfit >= price))) {
    return reply(400, { success: false, error: 'Take profit is on the wrong side of the current market price.' });
  }

  const contractSize = contractSizeFor(symbol);
  const marginUsed = (price * volume * contractSize) / leverage;
  const id = 'TRD-' + crypto.randomUUID().toUpperCase();
  const client = await d.connect();
  try {
    await client.query('BEGIN');
    const accountResult = await client.query('SELECT id,email,name,balance,demo_balance,allow_trading,risk_status FROM axi_users WHERE id=$1 FOR UPDATE', [String(user.uid || '')]);
    const account = accountResult.rows[0];
    if (!account) { await client.query('ROLLBACK'); return reply(404, { success: false, error: 'Account not found.' }); }
    if (!isDemo && (account.allow_trading === false || String(account.risk_status || '').toUpperCase() === 'RESTRICTED')) {
      await client.query('ROLLBACK');
      return reply(403, { success: false, error: 'Trading is not enabled for this account.' });
    }
    // Idempotency: a retried request carrying the same client order ID gets
    // the original position back instead of a duplicate (the timeout-retry
    // hazard). Checked under the account row lock; the unique partial index
    // on (user_id, client_order_id) is the backstop.
    const clientOrderId = normalizeClientOrderId(input.clientOrderId);
    if (clientOrderId) {
      const existing = await client.query(
        'SELECT * FROM axi_trade_positions WHERE user_id=$1 AND client_order_id=$2',
        [account.id, clientOrderId],
      );
      if (existing.rows[0]) {
        await client.query('ROLLBACK');
        return reply(200, {
          success: true,
          duplicate: true,
          position: shape(existing.rows[0]),
          message: 'This order was already placed — the duplicate request was ignored and no new position was opened.',
        });
      }
    }
    // A demo order is margin-tested against the practice balance and nothing
    // else; a live order is tested against the real balance.
    const balance = Number((isDemo ? account.demo_balance : account.balance) || 0);
    // A parked limit order reserves nothing, so it is not margin-tested here;
    // the test is applied when the engine fills it.
    if (fillable && marginUsed > balance) {
      await client.query('ROLLBACK');
      return reply(409, {
        success: false,
        error: `Insufficient free margin. This order needs ${money(marginUsed)} and your ${isDemo ? 'demo practice ' : ''}balance is ${money(balance)}.`,
        requiredMargin: marginUsed, balance,
      });
    }
    // Spot positions carry a 30-day expiry and accrue swap daily. An unfilled
    // limit order is stored as PENDING and holds no margin until it fills.
    const status = fillable ? 'OPEN' : 'PENDING';
    const swapRate = swapRateFor(symbol, side);
    const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
    const inserted = await client.query(
      `INSERT INTO axi_trade_positions(id,user_id,user_email,symbol,side,volume,open_price,stop_loss,take_profit,leverage,contract_size,margin_used,status,order_type,swap_rate,expires_at,is_demo,source,client_order_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [id, account.id, String(account.email || user.email || ''), symbol, side, volume, price, stopLoss, takeProfit, leverage, contractSize, fillable ? marginUsed : 0, status, orderType, swapRate, expiresAt, isDemo, input.source || 'terminal', clientOrderId]
    );
    await client.query(
      `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_OPENED',$2,$3,$4)`,
      [String(account.email || ''), account.id, String(account.email || ''), JSON.stringify({ positionId: id, symbol, side, volume, price, leverage, marginUsed, demo: isDemo, source: input.source || 'terminal', botStrategy: input.botStrategy || null, clientOrderId: clientOrderId || null })]
    );
    await client.query('COMMIT');

    // A demo fill is practice: no email is sent and no real money moves.
    if (isDemo) {
      return reply(201, {
        success: true,
        position: shape(inserted.rows[0]),
        message: fillable
          ? `[Demo] ${side} ${volume} lots ${symbol} opened at ${price}.`
          : `[Demo] ${side} ${orderLabel} order placed at ${price}. It fills when the market reaches that price.`,
      });
    }

    if (!fillable) {
      void sendAxiBrandedEmail(String(account.email || ''), `Your ${side} ${orderLabel} order on ${symbol} is working`, {
        event: 'trade_opened', eyebrow: 'Trading', title: `${orderLabel === 'stop' ? 'Stop' : 'Limit'} order placed`,
        preheader: `${side} ${volume} lots ${symbol} at your ${orderLabel} of ${price}.`,
        intro: `Your ${orderLabel} order is working and will fill only when the market reaches your price.`,
        firstName: String(account.name || '').trim().split(/\s+/)[0] || null,
        rows: [
          ['Instrument', symbol], ['Direction', side], ['Volume', `${volume} lots`],
          ['Trigger price', price.toFixed(5)], ['Market at order', markPrice.toFixed(5)],
          ['Stop loss', stopLoss === null ? 'Not set' : stopLoss.toFixed(5)],
          ['Take profit', takeProfit === null ? 'Not set' : takeProfit.toFixed(5)],
          ['Reference', id]
        ],
        cta: { label: 'View working orders', path: '/dashboard' },
        note: 'No margin is held until this order fills. You can cancel it any time before it is triggered.'
      }).catch(error => console.error('[Axi trading] limit-order email failed:', error));
      return reply(201, { success: true, position: shape(inserted.rows[0]), message: `${side} ${orderLabel} order placed at ${price}. It fills when the market reaches that price.` });
    }

    void sendAxiBrandedEmail(String(account.email || ''), `Your ${side} order on ${symbol} is open`, {
      event: 'trade_opened', eyebrow: 'Trading', title: 'Your position is open',
      preheader: `${side} ${volume} lots ${symbol} filled at ${price}.`,
      intro: 'Your market order was filled and the position is now open on your account.',
      firstName: String(account.name || '').trim().split(/\s+/)[0] || null,
      rows: [
        ['Instrument', symbol],
        ['Direction', side],
        ['Volume', `${volume} lots`],
        ['Open price', price.toFixed(5)],
        ['Stop loss', stopLoss === null ? 'Not set' : stopLoss.toFixed(5)],
        ['Take profit', takeProfit === null ? 'Not set' : takeProfit.toFixed(5)],
        ['Leverage', `1:${leverage}`],
        ['Margin used', money(marginUsed)],
        ['Reference', id]
      ],
      cta: { label: 'View open positions', path: '/dashboard' },
      note: 'Margin is held against your account while this position stays open. Profit and loss move with the live market price.'
    }).catch(error => console.error('[Axi trading] open-position email failed:', error));

    return reply(201, { success: true, position: shape(inserted.rows[0]), message: `${side} ${volume} lots ${symbol} opened at ${price}.` });
  } catch (e: any) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('[Axi trading] open position failed:', e?.message || e);
    return reply(500, { success: false, error: 'The order could not be placed. No position was opened.' });
  } finally { client.release(); }
}

export function registerTradeControlPlane(app: Express, getQuote: QuoteLookup) {
  /**
   * Open a position against the live quote.
   *
   * Every check that protects the account happens here, not in the browser:
   * trading permission, risk status, a fresh non-stale quote, a margin
   * requirement the balance can actually cover, and a sane volume/leverage.
   * The fill price is the server's quote, so a tampered client cannot choose
   * its own entry level.
   */
  app.post('/api/trades/open', requireAuth, async (req: any, res) => {
    const result = await placeTradeOrder(getQuote, {
      userId: String(req.user?.uid || ''),
      userEmail: String(req.user?.email || ''),
      userClaims: req.user || {},
      demo: req.body?.demo === true || String(req.body?.mode || '').toLowerCase() === 'demo',
      symbol: req.body?.symbol,
      side: req.body?.side,
      volume: req.body?.volume,
      leverage: req.body?.leverage,
      stopLoss: req.body?.stopLoss,
      takeProfit: req.body?.takeProfit,
      orderType: req.body?.orderType,
      limitPrice: req.body?.limitPrice,
      stopPrice: req.body?.stopPrice,
      source: 'terminal',
      clientOrderId: req.body?.clientOrderId,
    });
    return res.status(result.status).json(result.body);
  });

  /** Cancel a working order owned by the signed-in customer. */
  app.post('/api/trades/:id/cancel', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable. No order was cancelled.' });
    await ensureSchema();
    const id = String(req.params.id || '');
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id FROM axi_trade_positions WHERE id=$1 AND user_id=$2 AND status='PENDING' FOR UPDATE`,
        [id, String(req.user?.uid || '')]
      );
      if (!found.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, error: 'Pending order not found or already filled.' });
      }
      await client.query(
        `UPDATE axi_trade_positions SET status='CANCELLED',closed_at=NOW(),closed_by=$2 WHERE id=$1`,
        [id, String(req.user?.email || 'customer')]
      );
      await client.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_CANCELLED',$2,$3,$4)`,
        [String(req.user?.email || ''), String(req.user?.uid || ''), String(req.user?.email || ''), JSON.stringify({ positionId: id })]
      );
      await client.query('COMMIT');
      return res.json({ success: true, message: 'Pending order cancelled.' });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[Axi trading] pending cancellation failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'The pending order could not be cancelled.' });
    } finally { client.release(); }
  });

  /** Close an open position at the live quote and settle the P&L to the balance. */
  app.post('/api/trades/:id/close', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable. No position was closed.' });
    const user = req.user || {};
    const id = String(req.params.id || '');
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query('SELECT * FROM axi_trade_positions WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, String(user.uid || '')]);
      const position = found.rows[0];
      if (!position) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Open position not found.' }); }
      if (String(position.status) !== 'OPEN') { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'This position is already closed.' }); }

      const quote = getQuote(String(position.symbol));
      const price = Number(quote?.price);
      // A demo position can be closed at the last known price when the market is
      // shut; a live one needs a fresh quote to settle real money.
      const staleCloseBlocked = Boolean(quote?.stale) && !position.is_demo;
      if (!quote || !Number.isFinite(price) || price <= 0 || staleCloseBlocked) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'No live price is available to close this position. It remains open.' });
      }

      const accountResult = await client.query('SELECT id,email,name,balance,demo_balance FROM axi_users WHERE id=$1 FOR UPDATE', [String(position.user_id)]);
      const account = accountResult.rows[0];
      if (!account) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'The owning account no longer exists.' }); }
      const isDemoPos = Boolean(position.is_demo);

      const contractSize = Number(position.contract_size || contractSizeFor(String(position.symbol)));
      // Optional partial close: req.body.volume lots are settled now and the
      // remainder stays open at the same entry/SL/TP. Absent/invalid volume
      // (or >= the open volume) is the existing full close, unchanged.
      const positionVolume = Number(position.volume);
      const requestedClose = Number(req.body?.volume);
      const closeVolume = Number.isFinite(requestedClose) && requestedClose > 0 ? Number(requestedClose.toFixed(2)) : positionVolume;
      if (closeVolume > positionVolume) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, error: 'Close volume cannot exceed the open position volume.' });
      }
      const remainingVolume = Number((positionVolume - closeVolume).toFixed(2));
      const isPartial = closeVolume < positionVolume && remainingVolume >= 0.01;
      const effectiveCloseVolume = isPartial ? closeVolume : positionVolume;
      const grossPnl = positionPnl(String(position.side), Number(position.open_price), price, effectiveCloseVolume, contractSize);
      // Swap is recomputed from the stored open time rather than trusted from a
      // client-supplied figure, then added to the realised result.
      const swap = swapAccruedFor(String(position.symbol), String(position.side), price * effectiveCloseVolume * contractSize, new Date(position.opened_at), new Date());
      const pnl = Number((grossPnl + swap).toFixed(2));
      // A demo position settles against the practice balance only. Customer
      // money can never be debited or credited by a demo trade.
      const before = Number((isDemoPos ? account.demo_balance : account.balance) || 0);
      const after = Number((before + pnl).toFixed(2));

      if (isDemoPos) {
        await client.query(`UPDATE axi_users SET demo_balance=$2,updated_at=NOW() WHERE id=$1`, [account.id, after]);
      } else {
        await client.query(`UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1`, [account.id, after]);
      }
      if (isPartial) {
        const priorSwap = Number(position.swap_accrued || 0);
        const updated = await client.query(
          `UPDATE axi_trade_positions SET volume=$2,swap_accrued=$3 WHERE id=$1 RETURNING *`,
          [id, remainingVolume, Number((priorSwap + swap).toFixed(2))]
        );
        if (!isDemoPos) {
          await client.query(
            `INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor)
           VALUES($1,$2,'TRADE_PNL',$3,$4,$5,$6,$7,$8)`,
            [account.id, String(account.email || ''), pnl, before, after, `Partially closed ${position.side} ${effectiveCloseVolume} ${position.symbol}`, id, String(account.email || '')]
          );
        }
        await client.query(
          `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_PARTIALLY_CLOSED',$2,$3,$4)`,
          [String(account.email || ''), account.id, String(account.email || ''), JSON.stringify({ positionId: id, symbol: position.symbol, side: position.side, closedVolume: effectiveCloseVolume, remainingVolume, openPrice: Number(position.open_price), closePrice: price, pnl, balanceBefore: before, balanceAfter: after, demo: isDemoPos })]
        );
        await client.query('COMMIT');
        return res.json({
          success: true, partial: true, position: shape(updated.rows[0]),
          closedVolume: effectiveCloseVolume, remainingVolume, pnl, balanceBefore: before, balanceAfter: after,
          // Partial closes settle silently (no email) for both demo and live.
          message: `${isDemoPos ? '[Demo] ' : ''}Partially closed ${effectiveCloseVolume} of ${positionVolume} lots. Realised P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}. ${remainingVolume} lots remains open.`,
        });
      }

      const closed = await client.query(
        `UPDATE axi_trade_positions SET status='CLOSED',close_price=$2,realized_pnl=$3,swap_accrued=$4,closed_at=NOW(),closed_by=$5 WHERE id=$1 RETURNING *`,
        [id, price, pnl, swap, String(account.email || '')]
      );
      // The ledger records real money only; a demo settle stays out of it.
      if (!isDemoPos) {
        await client.query(
          `INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor)
           VALUES($1,$2,'TRADE_PNL',$3,$4,$5,$6,$7,$8)`,
          [account.id, String(account.email || ''), pnl, before, after, `Closed ${position.side} ${position.volume} ${position.symbol}`, id, String(account.email || '')]
        );
      }
      await client.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_CLOSED',$2,$3,$4)`,
        [String(account.email || ''), account.id, String(account.email || ''), JSON.stringify({ positionId: id, symbol: position.symbol, side: position.side, volume: Number(position.volume), openPrice: Number(position.open_price), closePrice: price, pnl, balanceBefore: before, balanceAfter: after, demo: isDemoPos })]
      );
      await client.query('COMMIT');

      // Demo closes are silent: no email, no balance email, no ledger entry.
      if (isDemoPos) {
        return res.json({
          success: true, position: shape(closed.rows[0]), pnl, balanceBefore: before, balanceAfter: after,
          message: `[Demo] Position closed. Practice P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}.`,
        });
      }

      const outcome = pnl > 0 ? 'closed in profit' : pnl < 0 ? 'closed at a loss' : 'closed at break even';
      void sendAxiBrandedEmail(String(account.email || ''), `Your ${position.symbol} position ${outcome}`, {
        event: 'trade_closed', eyebrow: 'Trading', title: pnl >= 0 ? 'Position closed in profit' : 'Position closed',
        preheader: `${position.side} ${position.volume} lots ${position.symbol} closed at ${price}. P&L ${money(pnl)}.`,
        intro: `Your ${String(position.side).toLowerCase()} position on ${position.symbol} was closed and the result has been settled against your account balance.`,
        firstName: String(account.name || '').trim().split(/\s+/)[0] || null,
        rows: [
          ['Instrument', String(position.symbol)],
          ['Direction', String(position.side)],
          ['Volume', `${Number(position.volume)} lots`],
          ['Open price', Number(position.open_price).toFixed(5)],
          ['Close price', price.toFixed(5)],
          ['Swap', money(swap)],
          ['Profit / loss', money(pnl)],
          ['Balance after', money(after)],
          ['Reference', id]
        ],
        cta: { label: 'View account', path: '/dashboard' },
        note: 'Profit and loss are settled at the price the position was closed at, after which the balance above applies.'
      }).catch(error => console.error('[Axi trading] close-position email failed:', error));

      return res.json({ success: true, position: shape(closed.rows[0]), pnl, balanceBefore: before, balanceAfter: after });
    } catch (e: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[Axi trading] close position failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'The position could not be closed.' });
    } finally { client.release(); }
  });

  /**
   * Reset the practice account: closes every open demo position at the current
   * mark and restores the practice balance to the starting figure. Real money,
   * real positions and the real ledger are untouched.
   */
  app.post('/api/demo/reset', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable.' });
    await ensureSchema();
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const account = await client.query('SELECT id,email FROM axi_users WHERE id=$1 FOR UPDATE', [String(req.user?.uid || '')]);
      if (!account.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Account not found.' }); }
      const closed = await client.query(
        `UPDATE axi_trade_positions SET status='CLOSED',closed_at=NOW(),closed_by='demo-reset',realized_pnl=0
         WHERE user_id=$1 AND is_demo=TRUE AND status IN ('OPEN','PENDING') RETURNING id`,
        [account.rows[0].id]
      );
      const updated = await client.query(
        `UPDATE axi_users SET demo_balance=$2,updated_at=NOW() WHERE id=$1 RETURNING demo_balance`,
        [account.rows[0].id, DEMO_START_BALANCE]
      );
      await client.query('COMMIT');
      return res.json({
        success: true,
        demoBalance: Number(updated.rows[0]?.demo_balance || DEMO_START_BALANCE),
        closed: closed.rowCount || 0,
        message: `Practice account reset to ${money(DEMO_START_BALANCE)}.`,
      });
    } catch (e: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[Axi trading] demo reset failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'The practice account could not be reset.' });
    } finally { client.release(); }
  });

  /** The signed-in customer's own open positions. */
  app.get('/api/trades', requireAuth, async (req: any, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable.' });
      const demo = String(req.query?.mode || '').toLowerCase() === 'demo';
      const { rows } = await d.query(
        `SELECT * FROM axi_trade_positions WHERE user_id=$1 AND status='OPEN' AND is_demo=$2 ORDER BY opened_at DESC`,
        [String(req.user?.uid || ''), demo]
      );
      const positions = rows.map((row) => {
        const quote = getQuote(String(row.symbol));
        const mark = Number(quote?.price);
        const contractSize = Number(row.contract_size || 0);
        const pnl = Number.isFinite(mark) && mark > 0
          ? Number(positionPnl(String(row.side), Number(row.open_price), mark, Number(row.volume), contractSize).toFixed(2))
          : null;
        return { ...shape(row), markPrice: Number.isFinite(mark) ? mark : null, unrealizedPnl: pnl };
      });
      const pendingResult = await d.query(
        `SELECT * FROM axi_trade_positions WHERE user_id=$1 AND status='PENDING' AND is_demo=$2 ORDER BY opened_at ASC`,
        [String(req.user?.uid || ''), demo]
      );
      const pendingOrders = pendingResult.rows.map((row) => {
        const quote = getQuote(String(row.symbol));
        const mark = Number(quote?.price);
        return { ...shape(row), markPrice: Number.isFinite(mark) && mark > 0 ? mark : null };
      });
      return res.set('Cache-Control', 'no-store').json({ success: true, positions, pendingOrders, source: 'postgres' });
    } catch (e) {
      console.error('[Axi trading] position read failed:', e);
      return res.status(503).json({ success: false, error: 'Positions are temporarily unavailable.' });
    }
  });

  /** Closed trade history for the signed-in customer. */
  app.get('/api/trades/history', requireAuth, async (req: any, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'Trade history is unavailable.' });
      const demo = String(req.query?.mode || '').toLowerCase() === 'demo';
      const { rows } = await d.query(
        `SELECT * FROM axi_trade_positions WHERE user_id=$1 AND status='CLOSED' AND is_demo=$2 ORDER BY closed_at DESC LIMIT 100`,
        [String(req.user?.uid || ''), demo]
      );
      return res.set('Cache-Control', 'no-store').json({ success: true, trades: rows.map(shape), source: 'postgres' });
    } catch (e) {
      return res.status(503).json({ success: false, error: 'Trade history is temporarily unavailable.' });
    }
  });

  /**
   * One pass of the spot engine.
   *
   * Fillable limit orders are promoted to OPEN, and any open position whose stop
   * loss or take profit has been reached is settled through exactly the same
   * transaction path a manual close uses. Running on a timer rather than on a
   * client ping means a stop still fires when the customer has closed the tab,
   * and the customer is emailed either way.
   */
  async function runEnginePass(): Promise<{ filled: number; closed: number }> {
    const d = db();
    if (!d) return { filled: 0, closed: 0 };
    await ensureSchema();
    let filled = 0;
    let closed = 0;

    const pending = await d.query(`SELECT * FROM axi_trade_positions WHERE status='PENDING' ORDER BY opened_at ASC LIMIT 200`);
    for (const row of pending.rows) {
      const quote = getQuote(String(row.symbol));
      const mark = Number(quote?.price);
      if (!Number.isFinite(mark) || mark <= 0 || (quote?.stale && !row.is_demo)) continue;
      const orderType = String(row.order_type || 'LIMIT').toUpperCase();
      const fillable = orderType === 'STOP'
        ? stopIsFillable(String(row.side), Number(row.open_price), mark)
        : orderType === 'LIMIT' && limitIsFillable(String(row.side), Number(row.open_price), mark);
      if (!fillable) continue;
      const orderLabel = orderType === 'STOP' ? 'stop' : 'limit';
      const client = await d.connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query(`SELECT * FROM axi_trade_positions WHERE id=$1 AND status='PENDING' FOR UPDATE`, [row.id]);
        if (!locked.rows[0]) { await client.query('ROLLBACK'); continue; }
        const isDemoRow = Boolean(row.is_demo);
        const account = await client.query('SELECT id,email,name,balance,demo_balance,allow_trading,risk_status FROM axi_users WHERE id=$1 FOR UPDATE', [String(row.user_id)]);
        if (!account.rows[0]) { await client.query('ROLLBACK'); continue; }
        if (!isDemoRow && (account.rows[0].allow_trading === false || String(account.rows[0].risk_status || '').toUpperCase() === 'RESTRICTED')) {
          // Leave the working order intact while the account is restricted.
          await client.query('ROLLBACK');
          continue;
        }
        // Fill at the current server quote, including stop slippage. The browser
        // supplied trigger is never treated as a guaranteed execution price.
        const fillPrice = mark;
        const margin = (fillPrice * Number(row.volume) * Number(row.contract_size)) / Number(row.leverage || 100);
        const stopLoss = row.stop_loss === null || row.stop_loss === undefined ? null : Number(row.stop_loss);
        const takeProfit = row.take_profit === null || row.take_profit === undefined ? null : Number(row.take_profit);
        const invalidExit = (stopLoss !== null && ((row.side === 'BUY' && stopLoss >= fillPrice) || (row.side === 'SELL' && stopLoss <= fillPrice)))
          || (takeProfit !== null && ((row.side === 'BUY' && takeProfit <= fillPrice) || (row.side === 'SELL' && takeProfit >= fillPrice)));
        if (invalidExit) {
          await client.query(`UPDATE axi_trade_positions SET status='CANCELLED',closed_at=NOW(),closed_by='engine' WHERE id=$1`, [row.id]);
          await client.query('COMMIT');
          continue;
        }
        const fillBalance = Number((isDemoRow ? account.rows[0].demo_balance : account.rows[0].balance) || 0);
        if (margin > fillBalance) {
          // Cannot fund the fill: cancel rather than leave it hanging forever.
          await client.query(`UPDATE axi_trade_positions SET status='CANCELLED',closed_at=NOW(),closed_by='engine' WHERE id=$1`, [row.id]);
          await client.query('COMMIT');
          continue;
        }
        await client.query(`UPDATE axi_trade_positions SET status='OPEN',open_price=$2,margin_used=$3,opened_at=NOW() WHERE id=$1`, [row.id, fillPrice, margin]);
        await client.query('COMMIT');
        filled += 1;
        if (isDemoRow) continue;
        void sendAxiBrandedEmail(String(account.rows[0].email || ''), `Your ${row.side} ${orderLabel} order on ${row.symbol} has filled`, {
          event: 'trade_opened', eyebrow: 'Trading', title: `${orderLabel === 'stop' ? 'Stop' : 'Limit'} order filled`,
          preheader: `${row.side} ${row.volume} lots ${row.symbol} filled at ${fillPrice}.`,
          intro: `The market reached your ${orderLabel} trigger and your order has been filled at the available market price.`,
          firstName: String(account.rows[0].name || '').trim().split(/\s+/)[0] || null,
          rows: [
            ['Instrument', String(row.symbol)], ['Direction', String(row.side)],
            ['Volume', `${Number(row.volume)} lots`], ['Fill price', fillPrice.toFixed(5)],
            ['Margin used', money(margin)], ['Reference', String(row.id)]
          ],
          cta: { label: 'View open positions', path: '/dashboard' },
          note: 'Margin is now held against your account for this position.'
        }).catch(error => console.error('[Axi trading] limit fill email failed:', error));
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
      } finally { client.release(); }
    }

    const open = await d.query(`SELECT * FROM axi_trade_positions WHERE status='OPEN' ORDER BY opened_at ASC LIMIT 400`);
    for (const row of open.rows) {
      const mark = Number(getQuote(String(row.symbol))?.price);
      if (!Number.isFinite(mark) || mark <= 0) continue;
      const trigger = triggeredExit(
        String(row.side), mark,
        row.stop_loss === null || row.stop_loss === undefined ? null : Number(row.stop_loss),
        row.take_profit === null || row.take_profit === undefined ? null : Number(row.take_profit)
      );
      if (!trigger) continue;
      const client = await d.connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query(`SELECT * FROM axi_trade_positions WHERE id=$1 AND status='OPEN' FOR UPDATE`, [row.id]);
        if (!locked.rows[0]) { await client.query('ROLLBACK'); continue; }
        const pos = locked.rows[0];
        const isDemoPos = Boolean(pos.is_demo);
        const account = await client.query('SELECT id,email,name,balance,demo_balance FROM axi_users WHERE id=$1 FOR UPDATE', [String(pos.user_id)]);
        if (!account.rows[0]) { await client.query('ROLLBACK'); continue; }
        const contractSize = Number(pos.contract_size || contractSizeFor(String(pos.symbol)));
        const gross = positionPnl(String(pos.side), Number(pos.open_price), trigger.price, Number(pos.volume), contractSize);
        const swap = swapAccruedFor(String(pos.symbol), String(pos.side), trigger.price * Number(pos.volume) * contractSize, new Date(pos.opened_at), new Date());
        const pnl = Number((gross + swap).toFixed(2));
        const before = Number((isDemoPos ? account.rows[0].demo_balance : account.rows[0].balance) || 0);
        const after = Number((before + pnl).toFixed(2));
        await client.query(
          isDemoPos
            ? 'UPDATE axi_users SET demo_balance=$2,updated_at=NOW() WHERE id=$1'
            : 'UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1',
          [account.rows[0].id, after]
        );
        await client.query(
          `UPDATE axi_trade_positions SET status='CLOSED',close_price=$2,realized_pnl=$3,swap_accrued=$4,closed_at=NOW(),closed_by=$5 WHERE id=$1`,
          [pos.id, trigger.price, pnl, swap, trigger.reason === 'stop_loss' ? 'stop-loss' : 'take-profit']
        );
        if (!isDemoPos) {
          await client.query(
            `INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor)
             VALUES($1,$2,'TRADE_PNL',$3,$4,$5,$6,$7,$8)`,
            [account.rows[0].id, String(account.rows[0].email || ''), pnl, before, after,
             `${trigger.reason === 'stop_loss' ? 'Stop loss' : 'Take profit'} on ${pos.side} ${pos.volume} ${pos.symbol}`, pos.id, 'engine']
          );
        }
        await client.query(
          `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_CLOSED',$2,$3,$4)`,
          ['engine:' + trigger.reason, account.rows[0].id, String(account.rows[0].email || ''), JSON.stringify({ positionId: pos.id, symbol: pos.symbol, side: pos.side, closePrice: trigger.price, pnl, swap, auto: trigger.reason })]
        );
        await client.query('COMMIT');
        closed += 1;
        if (isDemoPos) continue;
        void sendAxiBrandedEmail(String(account.rows[0].email || ''), `Your ${pos.symbol} ${trigger.reason === 'stop_loss' ? 'stop loss was triggered' : 'take profit was reached'}`, {
          event: 'trade_closed', eyebrow: 'Trading',
          title: trigger.reason === 'stop_loss' ? 'Stop loss triggered' : 'Take profit reached',
          preheader: `${pos.side} ${pos.volume} lots ${pos.symbol} closed automatically at ${trigger.price}.`,
          intro: `Your ${String(pos.side).toLowerCase()} position on ${pos.symbol} was closed automatically when the market reached your ${trigger.reason === 'stop_loss' ? 'stop loss' : 'take profit'} level.`,
          firstName: String(account.rows[0].name || '').trim().split(/\s+/)[0] || null,
          rows: [
            ['Instrument', String(pos.symbol)], ['Direction', String(pos.side)],
            ['Volume', `${Number(pos.volume)} lots`], ['Open price', Number(pos.open_price).toFixed(5)],
            ['Close price', trigger.price.toFixed(5)], ['Swap', money(swap)],
            ['Profit / loss', money(pnl)], ['Balance after', money(after)], ['Reference', String(pos.id)]
          ],
          cta: { label: 'View account', path: '/dashboard' },
          note: 'This position was closed by your own stop or target instruction, not manually.'
        }).catch(error => console.error('[Axi trading] auto-close email failed:', error));
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
      } finally { client.release(); }
    }

    return { filled, closed };
  }

  app.post('/api/admin/trades/engine/run', requireAdmin, async (_req, res) => {
    try {
      const result = await runEnginePass();
      return res.json({ success: true, ...result });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || 'Engine pass failed' });
    }
  });

  // The engine runs on the server clock so stops fire even with no browser
  // open. setInterval is unref'd so it never holds the process alive on its own.
  if (db()) {
    const timer = setInterval(() => {
      runEnginePass().catch((error) => console.error('[Axi trading] engine pass failed:', error));
    }, 30000);
    if (typeof (timer as any).unref === 'function') (timer as any).unref();
  }

  /** Administrator view of recent trading activity across all accounts. */
  app.get('/api/admin/trades', requireAdmin, async (_req, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
      const { rows } = await d.query(`SELECT t.*, u.name FROM axi_trade_positions t LEFT JOIN axi_users u ON u.id=t.user_id ORDER BY t.opened_at DESC LIMIT 200`);
      return res.set('Cache-Control', 'no-store').json({ success: true, trades: rows.map((r) => ({ ...shape(r), userName: r.name, userEmail: r.user_email })), source: 'postgres' });
    } catch (e) {
      return res.status(503).json({ success: false, error: 'Trading records unavailable' });
    }
  });
}
