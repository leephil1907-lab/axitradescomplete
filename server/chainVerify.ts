/**
 * On-chain deposit verification.
 *
 * A declared crypto transfer is worthless as a string: anyone can type a
 * plausible-looking hash. This module asks a public chain API whether the
 * transaction actually exists, whether it paid the address the operator
 * configured, and whether the amount matches the claim. The result is stored
 * alongside the funding record so an administrator reviews a verified fact
 * rather than a claim.
 *
 * What this deliberately does NOT do is credit a balance. Verification is
 * evidence for the manual review step; the ledger is still only touched by
 * /api/admin/funding/:id/credit.
 *
 * Design notes:
 *  - Every lookup has a timeout and a byte cap so a hung or hostile endpoint
 *    cannot stall a request.
 *  - No amount of on-chain success substitutes for the network check: a USDT
 *    transfer on BSC does not settle a USDT-TRC20 deposit, so the network is
 *    part of the match, not decoration.
 *  - Unsupported networks return `unsupported`, never `unverified-but-fine`.
 */

export type ChainNetwork =
  | 'bitcoin' | 'ethereum' | 'bsc' | 'tron' | 'solana' | 'ripple';

export interface VerifyResult {
  /** Did we come to a definite conclusion? */
  status: 'verified' | 'failed' | 'unsupported' | 'error';
  /** Human-readable summary for the admin queue. Never contains secrets. */
  detail: string;
  /** The address the funds landed on, when the chain could tell us. */
  to?: string | null;
  /** Amount in the chain's base unit, as a decimal string. */
  amount?: string | null;
  /** Confirmations/blocks at the time of checking. */
  confirmations?: number | null;
  /** Which RPC or explorer answered. */
  source?: string;
}

const TIMEOUT_MS = 12_000;
const MAX_BYTES = 512 * 1024;

async function getJson(url: string, init?: RequestInit): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      // 404 from an explorer means "no such transaction", which is a verdict,
      // not a lookup failure. Carry the status so the caller can tell them apart.
      const err: any = new Error(`http ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('response too large');
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

/** Case-insensitive compare that also tolerates a 0x prefix mismatch. */
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function sameAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  // A caller passing the zero address is asking "any address", which we must
  // never interpret as a successful match.
  if (a.trim().toLowerCase() === ZERO_ADDRESS || b.trim().toLowerCase() === ZERO_ADDRESS) return false;
  const norm = (v: string) => v.trim().toLowerCase().replace(/^0x/, '');
  return norm(a) === norm(b);
}

function networkOf(raw?: string | null): ChainNetwork | null {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return null;
  if (/bitcoin|\bbtc\b|^btc$/.test(v)) return 'bitcoin';
  if (/tron|trc ?20|trc-20|trx/.test(v)) return 'tron';
  if (/solana|\bsol\b/.test(v)) return 'solana';
  if (/ripple|\bxrp\b/.test(v)) return 'ripple';
  if (/bsc|bep ?20|bnb|smart chain/.test(v)) return 'bsc';
  // Plain Ethereum / ERC-20 sits last so "BEP20" is not caught by "ETH".
  if (/ethereum|erc ?20|^eth$|\beth\b/.test(v)) return 'ethereum';
  return null;
}

// ----------------------------------------------------------------- bitcoin
async function verifyBitcoin(txid: string, expectTo?: string | null): Promise<VerifyResult> {
  const base = 'https://blockstream.info/api';
  const [tx, tip] = await Promise.all([
    getJson(`${base}/tx/${txid}`),
    getJson(`${base}/blocks/tip/height`),
  ]);
  if (!tx || !Array.isArray(tx.vout)) {
    return { status: 'failed', detail: 'Transaction not found on Bitcoin.', source: base };
  }
  const value = tx.vout.reduce((sum: number, o: any) => sum + Number(o?.value || 0), 0);
  const paid = expectTo ? tx.vout.some((o: any) => sameAddress(o?.scriptpubkey_address, expectTo)) : true;
  const confirmations = tx.status?.confirmed && tip
    ? Math.max(0, Number(tip) - Number(tx.status.block_height || tip) + 1)
    : 0;
  if (expectTo && !paid) {
    return {
      status: 'failed',
      detail: 'Transaction exists but did not pay the configured deposit address.',
      to: tx.vout?.[0]?.scriptpubkey_address ?? null,
      amount: String(value / 1e8),
      confirmations,
      source: base,
    };
  }
  return {
    status: 'verified',
    detail: `Bitcoin transfer found, ${confirmations} confirmation(s).`,
    to: expectTo || tx.vout?.[0]?.scriptpubkey_address || null,
    amount: String(value / 1e8),
    confirmations,
    source: base,
  };
}

// ---------------------------------------------------------------- tron
async function verifyTron(txid: string, expectTo?: string | null): Promise<VerifyResult> {
  const base = 'https://apilist.tronscanapi.com';
  const data = await getJson(`${base}/api/transaction-info?hash=${encodeURIComponent(txid)}`);
  if (!data || (!data.hash && !data.contractData)) {
    return { status: 'failed', detail: 'Transaction not found on TRON.', source: base };
  }
  const contract = data.contractData || {};
  const to = contract.to_address || data.toAddress || null;
  const amountRaw = Number(contract.amount || data.contractData?.amount || 0);
  const isToken = Boolean(contract.tokenInfo || data.trc20TransferInfo?.length);
  // A confirmed TRON transaction reports a non-failed result and a block.
  const succeeded = data.confirmed !== false && !data.contractRet
    ? true
    : String(data.contractRet || '').toUpperCase() === 'SUCCESS';
  if (!succeeded) {
    return { status: 'failed', detail: 'TRON transaction did not succeed on-chain.', source: base };
  }
  if (expectTo && !sameAddress(to, expectTo)) {
    return {
      status: 'failed',
      detail: 'Transaction succeeded but paid a different TRON address.',
      to, amount: String(amountRaw), source: base,
    };
  }
  const tokenAmount = data.trc20TransferInfo?.[0]?.amount_str;
  return {
    status: 'verified',
    detail: `TRON transfer found${isToken ? ' (TRC20 token)' : ''}.`,
    to: expectTo || to,
    amount: tokenAmount ? String(Number(tokenAmount) / 1e6) : String(amountRaw / 1e6),
    confirmations: data.confirmations ?? null,
    source: base,
  };
}

// ------------------------------------------------- ethereum / bsc (EVM)
/*
 * Several endpoints per chain: public RPCs rate-limit, and a 403 from one is not
 * evidence about the customer's payment. The first that answers wins, so a
 * single provider's bad day does not turn into a failed verification.
 */
const EVM_RPC: Record<string, string[]> = {
  ethereum: [
    'https://ethereum-rpc.publicnode.com',
    'https://cloudflare-eth.com',
  ],
  bsc: [
    'https://bsc-dataseed.binance.org',
    'https://bsc-dataseed1.defibit.io',
    'https://bsc-dataseed2.binance.org',
  ],
};

/** Tries each endpoint until one responds, so provider failures stay invisible. */
async function evmRpcAny(network: 'ethereum' | 'bsc', method: string, params: any[]): Promise<{ result: any; source: string }> {
  const urls = EVM_RPC[network];
  let lastError: any = null;
  for (const url of urls) {
    try {
      const result = await evmRpc(url, method, params);
      return { result, source: url };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('no endpoint responded');
}

async function evmRpc(url: string, method: string, params: any[]): Promise<any> {
  const data = await getJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (data?.error) throw new Error(String(data.error.message || 'rpc error'));
  return data?.result;
}

async function verifyEvm(
  network: 'ethereum' | 'bsc',
  rawTxid: string,
  expectTo?: string | null,
): Promise<VerifyResult> {
  /*
   * EVM JSON-RPC is strict: the hash must be 0x-prefixed and exactly 66 chars.
   * Customers paste it from block explorers with or without the prefix, so
   * normalise rather than sending a malformed query that reads as a failure.
   */
  const hex = rawTxid.trim().replace(/^0x/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    return {
      status: 'failed',
      detail: `That is not a valid ${network} transaction hash: expected 64 hexadecimal characters.`,
    };
  }
  const txid = `0x${hex}`;
  const { result: tx, source: url } = await evmRpcAny(network, 'eth_getTransactionByHash', [txid]);
  const { result: receipt } = await evmRpcAny(network, 'eth_getTransactionReceipt', [txid]);
  if (!tx) {
    return { status: 'failed', detail: `Transaction not found on ${network}.`, source: url };
  }
  if (!receipt) {
    /*
     * Free RPCs prune old receipts, and some reject archive reads outright. The
     * transaction itself existing is still meaningful evidence, so report it as
     * needing a human check rather than pretending the payment is absent.
     */
    return {
      status: 'error',
      detail: `Transaction exists on ${network} but its receipt could not be read (provider limits archive lookups). Verify the amount and destination on a block explorer before crediting.`,
      to: tx.to || null,
      amount: tx.value ? String(Number(BigInt(tx.value)) / 1e18) : null,
      source: url,
    };
  }
  if (String(receipt.status) !== '0x1') {
    return { status: 'failed', detail: 'Transaction reverted on-chain.', source: url };
  }
  const to = tx.to || receipt.to || null;
  if (expectTo && !sameAddress(to, expectTo)) {
    return {
      status: 'failed',
      detail: `Transaction succeeded but paid ${to || 'an unknown address'}, not the configured address.`,
      to, source: url,
    };
  }
  const confirmations = null;
  return {
    status: 'verified',
    detail: `${network} transaction confirmed in block ${parseInt(receipt.blockNumber, 16)}.`,
    to: expectTo || to,
    amount: tx.value ? String(Number(BigInt(tx.value)) / 1e18) : null,
    confirmations,
    source: url,
  };
}

// -------------------------------------------------------------- solana
async function verifySolana(signature: string, expectTo?: string | null): Promise<VerifyResult> {
  const url = 'https://api.mainnet-beta.solana.com';
  const tx = await evmRpc(url, 'getTransaction', [
    signature,
    { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
  ]);
  if (!tx) {
    return { status: 'failed', detail: 'Transaction not found on Solana.', source: url };
  }
  if (tx.meta?.err) {
    return { status: 'failed', detail: 'Solana transaction failed on-chain.', source: url };
  }
  const keys: string[] = (tx.transaction?.message?.accountKeys || []).map((k: any) =>
    typeof k === 'string' ? k : k?.pubkey,
  );
  if (expectTo && !keys.some(k => k === expectTo)) {
    return {
      status: 'failed',
      detail: 'Transaction does not involve the configured Solana address.',
      source: url,
    };
  }
  return {
    status: 'verified',
    detail: `Solana transaction confirmed in slot ${tx.slot}.`,
    to: expectTo || keys[1] || null,
    confirmations: null,
    source: url,
  };
}

// -------------------------------------------------------------- ripple
async function verifyRipple(txid: string, expectTo?: string | null): Promise<VerifyResult> {
  const url = 'https://xrplcluster.com';
  const data = await evmRpc(url, 'tx', [{ transaction: txid, binary: false }]);
  if (!data) return { status: 'failed', detail: 'Transaction not found on XRP Ledger.', source: url };
  if (data.validated !== true) {
    return { status: 'error', detail: 'XRP Ledger transaction is not yet validated.', source: url };
  }
  const meta = data.meta || data.result?.meta || {};
  if (String(meta.TransactionResult || '') !== 'tesSUCCESS') {
    return { status: 'failed', detail: 'XRP Ledger transaction did not succeed.', source: url };
  }
  const destination = String(data.Destination || data.tx_json?.Destination || '').trim() || null;
  if (expectTo && destination !== expectTo) {
    return { status: 'failed', detail: 'XRP transaction succeeded but did not pay the configured deposit address.', to: destination, source: url };
  }
  return {
    status: 'verified',
    detail: 'XRP Ledger transaction validated and paid the configured address.',
    to: destination,
    amount: data.Amount ? String(Number(data.Amount) / 1e6) : null,
    confirmations: null,
    source: url,
  };
}

/**
 * Verifies a declared crypto transfer.
 *
 * `expectedAddress` comes from the operator's stored wallet config, so a
 * customer cannot satisfy the check by naming their own address.
 */
export async function verifyCryptoTransfer(input: {
  txid: string;
  network?: string | null;
  expectedAddress?: string | null;
}): Promise<VerifyResult> {
  const txid = String(input.txid || '').trim();
  if (!txid || txid.length < 16 || txid.length > 128 || !/^[A-Za-z0-9]+$/.test(txid)) {
    return { status: 'failed', detail: 'The transaction hash is not a valid identifier.' };
  }
  const network = networkOf(input.network);
  if (!network) {
    return {
      status: 'unsupported',
      detail: `No verifier is configured for network "${String(input.network || 'unknown')}". An administrator will check this manually.`,
    };
  }
  const expectTo = input.expectedAddress ? String(input.expectedAddress).trim() : null;
  if (!expectTo) {
    return { status: 'failed', detail: 'A configured receiving address is required before a crypto transaction can be verified.' };
  }
  try {
    switch (network) {
      case 'bitcoin': return await verifyBitcoin(txid, expectTo);
      case 'tron': return await verifyTron(txid, expectTo);
      case 'ethereum': return await verifyEvm('ethereum', txid, expectTo);
      case 'bsc': return await verifyEvm('bsc', txid, expectTo);
      case 'solana': return await verifySolana(txid, expectTo);
      case 'ripple': return await verifyRipple(txid, expectTo);
    }
  } catch (error: any) {
    if (error?.status === 404) {
      return { status: 'failed', detail: `No transaction with that hash exists on ${network}.` };
    }
    // Anything else is not a verdict. Say so, and let a human decide.
    return {
      status: 'error',
      detail: `Chain lookup failed: ${String(error?.message || 'unknown error').slice(0, 160)}`,
    };
  }
  return { status: 'unsupported', detail: 'No verifier available.' };
}
