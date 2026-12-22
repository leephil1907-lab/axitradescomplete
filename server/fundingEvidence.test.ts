import { describe, expect, it } from 'vitest';
import { canCreditCryptoWithReview, hasVerifiedCryptoEvidence } from './fundingEvidence';

const proof = {
  paymentMethodType: 'crypto',
  paymentMethodId: 'crypto-usdt-trc20',
  network: 'TRC20',
  recipient: 'TConfiguredReceiver',
};
const chain = {
  status: 'verified',
  network: 'TRC20',
  expectedAddress: 'TConfiguredReceiver',
  to: 'TConfiguredReceiver',
};

describe('crypto funding credit evidence', () => {
  it('accepts a chain verdict only when it matches the saved network and receiving address', () => {
    expect(hasVerifiedCryptoEvidence(proof, chain)).toBe(true);
  });

  it('rejects a claimed verified transaction with a different destination or network', () => {
    expect(hasVerifiedCryptoEvidence(proof, { ...chain, to: 'TAttackerWallet' })).toBe(false);
    expect(hasVerifiedCryptoEvidence(proof, { ...chain, network: 'ERC20' })).toBe(false);
    expect(hasVerifiedCryptoEvidence(proof, { ...chain, expectedAddress: 'TAttackerWallet' })).toBe(false);
  });

  it('blocks failed, unsupported, and missing chain results unless an explicit reasoned override is supplied', () => {
    expect(canCreditCryptoWithReview(proof, { ...chain, status: 'failed' }, false, '')).toBe(false);
    expect(canCreditCryptoWithReview(proof, null, true, 'too short')).toBe(false);
    expect(canCreditCryptoWithReview(proof, { ...chain, status: 'error' }, true, 'Checked independently on the official explorer')).toBe(true);
  });

  it('does not let a manual override bypass incomplete configured destination evidence', () => {
    expect(canCreditCryptoWithReview({ ...proof, recipient: '' }, null, true, 'Checked independently on the official explorer')).toBe(false);
    expect(canCreditCryptoWithReview({ ...proof, paymentMethodId: '' }, null, true, 'Checked independently on the official explorer')).toBe(false);
  });
});
