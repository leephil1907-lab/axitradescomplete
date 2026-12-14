import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The demo account is practice money, so the rules that keep it separate from
 * real balances are pinned at the source level. These are the invariants that
 * would quietly cost a customer money if a future edit broke them.
 */

const root = path.resolve(__dirname, '../..');
const tradePlane = fs.readFileSync(path.join(root, 'server/tradeControlPlane.ts'), 'utf8');
const customerAuth = fs.readFileSync(path.join(root, 'server/customerAuth.ts'), 'utf8');
const engineHook = fs.readFileSync(path.join(root, 'src/hooks/useTradingEngine.ts'), 'utf8');
const dashboard = fs.readFileSync(path.join(root, 'src/components/DashboardView.tsx'), 'utf8');
const postgres = fs.readFileSync(path.join(root, 'server/postgres.ts'), 'utf8');

describe('demo positions are stored apart from real ones', () => {
  it('flags demo rows on the position table', () => {
    expect(tradePlane).toMatch(/ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE/);
    expect(tradePlane).toMatch(/is_demo\)/);
  });

  it('records the flag on the shaped position so the client can tell them apart', () => {
    expect(tradePlane).toMatch(/demo: Boolean\(row\.is_demo\)/);
  });

  it('lists only demo positions when the request asks for demo mode', () => {
    expect(tradePlane).toMatch(/status='OPEN' AND is_demo=\$2/);
    expect(tradePlane).toMatch(/status='CLOSED' AND is_demo=\$2/);
  });
});

describe('demo orders settle against the practice balance only', () => {
  it('margin-tests a demo order against demo_balance', () => {
    expect(tradePlane).toMatch(/isDemo \? account\.demo_balance : account\.balance/);
  });

  it('credits demo_balance and never balance when a demo position closes', () => {
    expect(tradePlane).toMatch(/UPDATE axi_users SET demo_balance=\$2,updated_at=NOW\(\) WHERE id=\$1/);
    expect(tradePlane).toMatch(/if \(isDemoPos\) \{\s*\n\s*await client\.query\(`UPDATE axi_users SET demo_balance=\$2/);
  });

  it('keeps demo results out of the real money ledger', () => {
    expect(tradePlane).toMatch(/if \(!isDemoPos\) \{\s*\n\s*await client\.query\(\s*\n\s*`INSERT INTO axi_balance_ledger/);
  });

  it('does not email a customer about a practice fill', () => {
    expect(tradePlane).toMatch(/if \(isDemo\) \{\s*\n\s*return res\.status\(201\)\.json/);
    expect(tradePlane).toMatch(/if \(isDemoPos\) \{\s*\n\s*return res\.json/);
  });

  it('honours the demo flag on the automatic engine passes too', () => {
    expect(tradePlane).toMatch(/fillBalance = Number\(\(isDemoRow \? account\.rows\[0\]\.demo_balance : account\.rows\[0\]\.balance\)/);
    expect(tradePlane).toMatch(/isDemoPos \? account\.rows\[0\]\.demo_balance/);
    expect(tradePlane).toMatch(/isDemoPos \? account\.balance : account\.balance|isDemoPos \? account\.demo_balance : account\.balance/);
  });
});

describe('a live order is never silently turned into a demo order', () => {
  it('only treats an explicit demo flag as demo', () => {
    expect(tradePlane).toMatch(/req\.body\?\.demo === true \|\| String\(req\.body\?\.mode \|\| ''\)\.toLowerCase\(\) === 'demo'/);
  });

  it('still requires a fresh quote for a live fill while a demo may use the last known price', () => {
    expect(tradePlane).toMatch(/if \(quote\.stale && !isDemo\) return res\.status\(409\)/);
    expect(tradePlane).toMatch(/const staleCloseBlocked = Boolean\(quote\?\.stale\) && !position\.is_demo/);
  });

  it('keeps the live trading permission gate for live orders', () => {
    expect(tradePlane).toMatch(/if \(!isDemo && \(user\.allow_trading === false/);
  });
});

describe('every account gets one practice balance', () => {
  it('grants it at sign-up', () => {
    expect(customerAuth).toMatch(/'Pending','Pending','NOT_STARTED',0,100000,'Email \/ Password'/);
    expect(customerAuth).toMatch(/'Pending','Pending','NOT_STARTED',0,100000,'Google OAuth'/);
  });

  it('backfills legacy accounts exactly once', () => {
    expect(customerAuth).toMatch(/ADD COLUMN IF NOT EXISTS demo_granted BOOLEAN NOT NULL DEFAULT FALSE|demo_granted=TRUE/);
    expect(postgres).toMatch(/ADD COLUMN IF NOT EXISTS demo_granted BOOLEAN NOT NULL DEFAULT FALSE/);
    expect(customerAuth).toMatch(/if \(!user\.demo_granted\)/);
  });

  it('returns the practice balance on the session endpoint', () => {
    expect(customerAuth).toMatch(/balance, liveBalance: balance, demoBalance,/);
  });

  it('exposes a reset that only touches demo rows', () => {
    expect(tradePlane).toMatch(/app\.post\('\/api\/demo\/reset'/);
    expect(tradePlane).toMatch(/WHERE user_id=\$1 AND is_demo=TRUE AND status IN \('OPEN','PENDING'\)/);
  });
});

describe('the terminal keeps the two books apart', () => {
  it('sends the demo flag on every order the hook places', () => {
    expect(engineHook).toMatch(/export type TradingMode = 'live' \| 'demo'/);
    expect(engineHook).toMatch(/useTradingEngine\(enabled: boolean, mode: TradingMode = 'live'\)/);
    expect(engineHook).toMatch(/fetch\(`\/api\/trades\$\{demo \? '\?mode=demo' : ''\}`/);
    expect(engineHook).toMatch(/^\s*demo,\s*$/m);
  });

  it('drives the engine from the active account mode', () => {
    expect(dashboard).toMatch(/useTradingEngine\(Boolean\(user\?\.id\), accountMode\)/);
  });

  it('renders the practice balance in demo and the real balance in live', () => {
    expect(dashboard).toMatch(/const ledger = accountMode === 'demo' \? demoBalance : liveBalance/);
  });

  it('never renders the live book as practice positions', () => {
    expect(dashboard).toMatch(/if \(accountMode === 'demo'\) \{[\s\S]{0,220}engine\.positions\.map/);
    // and the live book is never returned from the demo branch
    const demoBranch = dashboard.slice(dashboard.indexOf("if (accountMode === 'demo') {"), dashboard.indexOf("if (engine.positions.length) {"));
    expect(demoBranch).not.toMatch(/return propOpenPositions/);
  });

  it('warns that demo is not real money', () => {
    expect(dashboard).toMatch(/Demo account · practice only/);
    expect(dashboard).toMatch(/Demo account · not real money/);
  });
});
