/**
 * Server-side gates for crypto funding credits. A transaction ID is not enough:
 * the destination and network must match the wallet configuration stored when
 * the declaration was submitted. Manual overrides remain possible, but require
 * an explicit administrator decision and a durable reason.
 */
export function hasVerifiedCryptoEvidence(proof: any, chain: any): boolean {
  const network = String(proof?.network || '').trim();
  const address = String(proof?.recipient || '').trim();
  return proof?.paymentMethodType === 'crypto'
    && Boolean(String(proof?.paymentMethodId || '').trim())
    && Boolean(network && address)
    && chain?.status === 'verified'
    && String(chain?.network || '').trim() === network
    && String(chain?.expectedAddress || '').trim() === address
    && String(chain?.to || '').trim() === address;
}

export function canCreditCryptoWithReview(
  proof: any,
  chain: any,
  manualOverride: boolean,
  reason: unknown,
): boolean {
  if (hasVerifiedCryptoEvidence(proof, chain)) return true;
  const reviewReason = String(reason || '').trim();
  return proof?.paymentMethodType === 'crypto'
    && Boolean(String(proof?.paymentMethodId || '').trim())
    && Boolean(String(proof?.network || '').trim())
    && Boolean(String(proof?.recipient || '').trim())
    && manualOverride === true
    && reviewReason.length >= 20;
}
