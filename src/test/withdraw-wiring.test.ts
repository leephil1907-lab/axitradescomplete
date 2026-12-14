import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The withdraw tab said "enabled" and then refused every request.
 *
 * FundsView validated the form, then toasted "Withdrawal requests are not
 * currently available. No funds were deducted and no request was submitted." —
 * while POST /api/withdraw was fully built: KYC gate, per-account
 * allow_withdrawals, risk hold, balance row lock, hold debit, ledger entry,
 * admin review queue, confirmation email.
 *
 * Same shape as the trading ticket that was never connected. These tests pin
 * the wiring so it cannot silently regress.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('customer withdrawal is wired to the server engine', () => {
  const funds = read('src/components/FundsView.tsx');

  it('no longer stubs the submit handler', () => {
    expect(funds).not.toContain('No customer withdrawal-request endpoint is currently wired');
    expect(funds).not.toContain('Withdrawal requests are not currently available');
  });

  it('POSTs to /api/withdraw with credentials and the destination fields', () => {
    expect(funds).toContain("fetch('/api/withdraw'");
    expect(funds).toContain("method: 'POST'");
    expect(funds).toContain("credentials: 'include'");
    for (const field of ['address', 'memo', 'bankName', 'accountName', 'accountNumber', 'swift', 'walletEmail']) {
      expect(funds).toContain(field);
    }
  });

  it('adopts the post-hold balance the server returns', () => {
    expect(funds).toContain('const nextBalance = Number(data?.balance);');
    expect(funds).toContain('setLiveBalance(nextBalance);');
  });

  it('surfaces the server gate codes in plain language', () => {
    for (const code of ['KYC_REQUIRED', 'WITHDRAWALS_DISABLED', 'ACCOUNT_RESTRICTED', 'RISK_RESTRICTED', 'INSUFFICIENT_BALANCE']) {
      expect(funds).toContain(code);
    }
  });
});

describe('the withdraw tab is honest about eligibility', () => {
  const funds = read('src/components/FundsView.tsx');

  it('reads the server capability rather than assuming enabled', () => {
    expect(funds).toContain("fetch('/api/me/capabilities'");
    expect(funds).toContain('withdrawCapability');
    // KYC is no longer a hard block on asking: it is advisory on the form and
    // carried to the administrator with the request.
    expect(funds).toContain('Verification is not complete yet');
  });

  it('disables submit until the account is actually eligible', () => {
    expect(funds).toContain('withdrawCapability.known && !withdrawCapability.allowed');
  });
});

describe('server withdrawal gates remain in place', () => {
  const src = read('server/controlPlane.ts');

  it('checks account flags, risk and balance before debiting', () => {
    expect(src).toContain('WITHDRAWALS_DISABLED');
    expect(src).toContain('RISK_RESTRICTED');
    expect(src).toContain('INSUFFICIENT_BALANCE');
    // balance row is locked before the hold is taken
    expect(src).toContain('SELECT id,email,balance FROM axi_users WHERE id=$1 FOR UPDATE');
    expect(src).toContain("'WITHDRAWAL_HOLD'");
  });

  it('lets any account with a balance request a withdrawal without a KYC block', () => {
    // The request is a request: an unverified customer may still ask, and the
    // administrator sees their KYC status on the queue row before deciding.
    // A hard KYC gate here meant unverified customers could never apply at all.
    expect(src).not.toMatch(/code: 'KYC_REQUIRED'/);
    expect(src).toContain('kycVerified');
    expect(src).toContain('kyc_status');
  });

  it('holds funds in PENDING_REVIEW rather than paying out', () => {
    expect(src).toContain("'PENDING_REVIEW'");
    expect(src).toContain("status='APPROVED'");
    expect(src).toContain("'WITHDRAWAL_RELEASE'");
  });
});

describe('admin withdrawal queue stays actionable through payout', () => {
  const server = read('server/controlPlane.ts');
  const admin = read('admin-console/src/App.tsx');

  it('identifies the actual database source and includes approved payouts on request', () => {
    expect(server).toContain("req.query.includeApproved === '1'");
    expect(server).toContain("['PENDING_REVIEW','APPROVED'] : ['PENDING_REVIEW']");
    expect(server).toContain("source:'postgres',withdrawals:rows");
    expect(admin).toContain('/api/admin/withdrawals/pending?includeApproved=1');
  });

  it('counts reviews separately from approved payouts and offers mark paid', () => {
    expect(admin).toContain("withdrawals: withdrawals.data.filter(r => String(r.status).toUpperCase() === 'PENDING_REVIEW').length");
    expect(admin).toContain('/paid`');
    expect(admin).toContain('Mark paid');
  });

  it('uses admin logo files that exist in the public build', () => {
    for (const name of ['axi-email-logo-red.svg', 'axi-email-logo-white.svg']) {
      expect(admin).toContain('/' + name);
      expect(fs.existsSync(path.join(root, 'public', name))).toBe(true);
    }
  });
});
