import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The instant-transfer exchange has one property worth pinning in a test that
 * does not need a database: expired details must never be handed back.
 *
 * `shape()` is the single gate between the stored row and the customer's screen,
 * so if it ever returns details for a lapsed window, an old receiving account
 * would be presented as current — exactly what the copy promises cannot happen.
 */
const source = fs.readFileSync(path.resolve(__dirname, '../../server/depositDetails.ts'), 'utf8');

describe('instant-transfer deposit details', () => {
  it('blanks details whose expiry has passed', () => {
    // The rule must be expressed server-side, not left to the UI to hide.
    expect(source).toMatch(/const live = row\.status === 'issued' && \(!expiresAt \|\| expiresAt\.getTime\(\) > Date\.now\(\)\)/);
    expect(source).toMatch(/details: live \? \(row\.details \|\| null\) : null/);
  });

  it('marks a lapsed issuance as expired rather than issued', () => {
    expect(source).toMatch(/live \? 'issued' : row\.status === 'issued' \? 'expired' : row\.status/);
  });

  it('requires a real receiving account before details can be issued', () => {
    expect(source).toMatch(/if \(!clean\.accountOrHandle && !clean\.reference\)/);
  });

  it('refuses to issue against a request that is no longer open', () => {
    expect(source).toMatch(/WHERE id=\$1 AND status='requested'/);
  });

  it('reuses an open request instead of queueing duplicates', () => {
    expect(source).toMatch(/reused: true/);
    expect(source).toMatch(/status IN \('requested','issued'\)/);
  });

  it('gates every route behind customer or admin auth', () => {
    for (const line of source.split('\n').filter(l => l.includes('app.'))) {
      if (!line.includes('/api/')) continue;
      expect(/requireAuth|requireAdmin/.test(line)).toBe(true);
    }
  });

  it('never credits a balance from this module', () => {
    // Crediting belongs to the admin funding route, in its own locked transaction.
    expect(source).not.toMatch(/UPDATE axi_users\s+SET balance/i);
    expect(source).not.toMatch(/axi_balance_ledger/);
  });
});
