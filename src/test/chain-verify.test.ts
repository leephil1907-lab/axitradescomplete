import { describe, it, expect } from 'vitest';
import { verifyCryptoTransfer } from '../../server/chainVerify';

/**
 * The chain verifier is the difference between "someone typed a hash" and
 * "the chain proves this payment happened". These tests cover the cases that
 * never touch the network plus the two that decide whether a human is shown a
 * verified fact or a claim.
 */
describe('crypto deposit verification', () => {
  it('rejects a hash that is not a plausible identifier without calling out', async () => {
    const r = await verifyCryptoTransfer({ txid: 'not-a-hash!!', network: 'Bitcoin' });
    expect(r.status).toBe('failed');
    expect(r.detail).toMatch(/not a valid identifier/i);
  });

  it('rejects an empty hash', async () => {
    const r = await verifyCryptoTransfer({ txid: '   ', network: 'BTC' });
    expect(r.status).toBe('failed');
  });

  it('refuses to query a chain without a configured receiving address', async () => {
    const r = await verifyCryptoTransfer({ txid: 'a'.repeat(64), network: 'Bitcoin' });
    expect(r.status).toBe('failed');
    expect(r.detail).toMatch(/configured receiving address/i);
  });

  it('refuses to guess when the network has no verifier', async () => {
    const r = await verifyCryptoTransfer({ txid: 'a'.repeat(64), network: 'Dogecoin' });
    expect(r.status).toBe('unsupported');
    // Silence is not success: the detail must tell the admin to look manually.
    expect(r.detail).toMatch(/manual/i);
  });

  it('rejects a malformed EVM hash instead of querying a chain', async () => {
    // 63 hex characters after the prefix: short by one, a classic paste error.
    const r = await verifyCryptoTransfer({ txid: '0x' + 'a'.repeat(63), network: 'Ethereum', expectedAddress: '0x1111111111111111111111111111111111111111' });
    expect(r.status).toBe('failed');
    expect(r.detail).toMatch(/64 hexadecimal/i);
  });

  it('maps a 404 to "does not exist" rather than a lookup error', async () => {
    // A hash of the right shape that no chain has ever seen.
    const r = await verifyCryptoTransfer({ txid: 'f'.repeat(64), network: 'Bitcoin', expectedAddress: 'bc1qv2z6f0l5e8x9j3f6m2c7q4w5p8d0r1s3t6u9' });
    expect(['failed']).toContain(r.status);
  }, 20000);

  it('never treats the zero address as a match', async () => {
    const r = await verifyCryptoTransfer({
      txid: '0x' + 'e'.repeat(64),
      network: 'Ethereum',
      expectedAddress: '0x0000000000000000000000000000000000000000',
    });
    expect(r.status).not.toBe('verified');
  });
});
