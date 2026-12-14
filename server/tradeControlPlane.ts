import type { Express, Request } from 'express';
import { sendAxiBrandedEmail } from '../emailService';
import { requireAdmin, requireAuth } from './adminAuth';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  return pool;
}

function actor(req: Request) { return String((req as any).adminEmail || 'system'); }

/**
 * Contract size per instrument, mirroring the values the terminal already uses
 * for its own P&L display. This must stay server-side: the browser may not
 * dictate how much a lot of gold is worth when real balances move.
 */
export function contractSizeFor(symbol: string): number {
  const s = String(symbol || '').toUpperCase();
  if (s.includes('BTC') || s.includes('ETH')) return 1;
  if (s.includes('XAU') || s.includes('XAG')) return 100;
  if (s.includes('US30') || s.includes('SPX') || s.includes('NAS') || s.includes('US500')) return 1;
  return 100000;
}

/** Signed P&L in account currency for a closed or open position. */
export function positionPnl(side: string, openPrice: number, markPrice: number, volume: number, contractSize: number): number {
  const diff = String(side).toUpperCase() === 'SELL' ? openPrice - markPrice : markPrice - openPrice;
  return diff * volume * contractSize;
}

export type QuoteLookup = (symbol: string) => { price?: number; stale?: boolean; status?: string } | undefined;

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
      CREATE INDEX IF NOT EXISTS axi_trade_user_idx ON axi_trade_positions(user_id, opened_at DESC);
      CREATE INDEX IF NOT EXISTS axi_trade_open_idx ON axi_trade_positions(status, opened_at DESC);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

const MAX_VOLUME = 200;
const ALLOWED_LEVERAGE = new Set([1, 2, 5, 10, 20, 30, 50, 100, 200, 300, 400, 500]);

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
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable. No position was opened.' });
    const user = req.user || {};
    if (user.allow_trading === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED') {
      return res.status(403).json({ success: false, error: 'Trading is not enabled for this account.' });
    }
    const symbol = String(req.body?.symbol || '').toUpperCase().trim().slice(0, 24);
    const side = String(req.body?.side || '').toUpperCase().trim();
    const volume = Number(req.body?.volume);
    const leverage = Number(req.body?.leverage || 100);
    const stopLoss = req.body?.stopLoss === '' || req.body?.stopLoss === null || req.body?.stopLoss === undefined ? null : Number(req.body.stopLoss);
    const takeProfit = req.body?.takeProfit === '' || req.body?.takeProfit === null || req.body?.takeProfit === undefined ? null : Number(req.body.takeProfit);

    if (!symbol) return res.status(400).json({ success: false, error: 'Select an instrument before placing an order.' });
    if (side !== 'BUY' && side !== 'SELL') return res.status(400).json({ success: false, error: 'Order side must be BUY or SELL.' });
    if (!Number.isFinite(volume) || volume <= 0 || volume > MAX_VOLUME) return res.status(400).json({ success: false, error: `Volume must be between 0 and ${MAX_VOLUME} lots.` });
    if (!ALLOWED_LEVERAGE.has(leverage)) return res.status(400).json({ success: false, error: 'Unsupported leverage for this account.' });
    for (const [label, value] of [['Stop loss', stopLoss], ['Take profit', takeProfit]] as Array<[string, number | null]>) {
      if (value !== null && (!Number.isFinite(value) || value <= 0)) return res.status(400).json({ success: false, error: `${label} must be a positive price.` });
    }

    const quote = getQuote(symbol);
    const price = Number(quote?.price);
    if (!quote || !Number.isFinite(price) || price <= 0) return res.status(409).json({ success: false, error: 'No live price is available for this instrument. No order was placed.' });
    if (quote.stale) return res.status(409).json({ success: false, error: 'The market feed for this instrument is stale. No order was placed.' });

    // Reject stops that are on the wrong side of the market — they would either
    // trigger instantly or never be reachable.
    if (stopLoss !== null && ((side === 'BUY' && stopLoss >= price) || (side === 'SELL' && stopLoss <= price))) {
      return res.status(400).json({ success: false, error: 'Stop loss is on the wrong side of the current market price.' });
    }
    if (takeProfit !== null && ((side === 'BUY' && takeProfit <= price) || (side === 'SELL' && takeProfit >= price))) {
      return res.status(400).json({ success: false, error: 'Take profit is on the wrong side of the current market price.' });
    }

    const contractSize = contractSizeFor(symbol);
    const marginUsed = (price * volume * contractSize) / leverage;
    const id = 'TRD-' + crypto.randomUUID().toUpperCase();
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const accountResult = await client.query('SELECT id,email,name,balance,allow_trading,risk_status FROM axi_users WHERE id=$1 FOR UPDATE', [String(user.uid || '')]);
      const account = accountResult.rows[0];
      if (!account) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Account not found.' }); }
      if (account.allow_trading === false || String(account.risk_status || '').toUpperCase() === 'RESTRICTED') {
        await client.query('ROLLBACK');
        return res.status(403).json({ success: false, error: 'Trading is not enabled for this account.' });
      }
      const balance = Number(account.balance || 0);
      if (marginUsed > balance) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: `Insufficient free margin. This order needs ${money(marginUsed)} and your balance is ${money(balance)}.`, requiredMargin: marginUsed, balance });
      }
      const inserted = await client.query(
        `INSERT INTO axi_trade_positions(id,user_id,user_email,symbol,side,volume,open_price,stop_loss,take_profit,leverage,contract_size,margin_used,status)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'OPEN') RETURNING *`,
        [id, account.id, String(account.email || user.email || ''), symbol, side, volume, price, stopLoss, takeProfit, leverage, contractSize, marginUsed]
      );
      await client.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_OPENED',$2,$3,$4)`,
        [String(account.email || ''), account.id, String(account.email || ''), JSON.stringify({ positionId: id, symbol, side, volume, price, leverage, marginUsed })]
      );
      await client.query('COMMIT');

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

      return res.status(201).json({ success: true, position: shape(inserted.rows[0]), message: `${side} ${volume} lots ${symbol} opened at ${price}.` });
    } catch (e: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[Axi trading] open position failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'The order could not be placed. No position was opened.' });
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
      if (!quote || !Number.isFinite(price) || price <= 0 || quote.stale) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'No live price is available to close this position. It remains open.' });
      }

      const accountResult = await client.query('SELECT id,email,name,balance FROM axi_users WHERE id=$1 FOR UPDATE', [String(position.user_id)]);
      const account = accountResult.rows[0];
      if (!account) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'The owning account no longer exists.' }); }

      const contractSize = Number(position.contract_size || contractSizeFor(String(position.symbol)));
      const pnl = Number(positionPnl(String(position.side), Number(position.open_price), price, Number(position.volume), contractSize).toFixed(2));
      const before = Number(account.balance || 0);
      const after = Number((before + pnl).toFixed(2));

      await client.query(`UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1`, [account.id, after]);
      const closed = await client.query(
        `UPDATE axi_trade_positions SET status='CLOSED',close_price=$2,realized_pnl=$3,closed_at=NOW(),closed_by=$4 WHERE id=$1 RETURNING *`,
        [id, price, pnl, String(account.email || '')]
      );
      await client.query(
        `INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor)
         VALUES($1,$2,'TRADE_PNL',$3,$4,$5,$6,$7,$8)`,
        [account.id, String(account.email || ''), pnl, before, after, `Closed ${position.side} ${position.volume} ${position.symbol}`, id, String(account.email || '')]
      );
      await client.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'TRADE_CLOSED',$2,$3,$4)`,
        [String(account.email || ''), account.id, String(account.email || ''), JSON.stringify({ positionId: id, symbol: position.symbol, side: position.side, volume: Number(position.volume), openPrice: Number(position.open_price), closePrice: price, pnl, balanceBefore: before, balanceAfter: after })]
      );
      await client.query('COMMIT');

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

  /** The signed-in customer's own open positions. */
  app.get('/api/trades', requireAuth, async (req: any, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'Trading is unavailable.' });
      const { rows } = await d.query(`SELECT * FROM axi_trade_positions WHERE user_id=$1 AND status='OPEN' ORDER BY opened_at DESC`, [String(req.user?.uid || '')]);
      const positions = rows.map((row) => {
        const quote = getQuote(String(row.symbol));
        const mark = Number(quote?.price);
        const contractSize = Number(row.contract_size || 0);
        const pnl = Number.isFinite(mark) && mark > 0
          ? Number(positionPnl(String(row.side), Number(row.open_price), mark, Number(row.volume), contractSize).toFixed(2))
          : null;
        return { ...shape(row), markPrice: Number.isFinite(mark) ? mark : null, unrealizedPnl: pnl };
      });
      return res.set('Cache-Control', 'no-store').json({ success: true, positions, source: 'postgres' });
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
      const { rows } = await d.query(`SELECT * FROM axi_trade_positions WHERE user_id=$1 AND status='CLOSED' ORDER BY closed_at DESC LIMIT 100`, [String(req.user?.uid || '')]);
      return res.set('Cache-Control', 'no-store').json({ success: true, trades: rows.map(shape), source: 'postgres' });
    } catch (e) {
      return res.status(503).json({ success: false, error: 'Trade history is temporarily unavailable.' });
    }
  });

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
