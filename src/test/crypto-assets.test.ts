import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CRYPTO_ASSETS,
  CRYPTO_FALLBACK_ICON,
  resolveCryptoAsset,
  cryptoAssetTitle,
  cryptoTransferTitle,
  cryptoSendOnly,
  displayCryptoNetwork,
  cryptoAssetByTicker,
} from '../data/cryptoAssets';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('crypto asset resolver: every coin keeps its real ticker', () => {
  it('resolves the live admin free-text asset values to canonical tickers', () => {
    // The exact values stored in September's live rows (and seen on /api/payment-methods).
    expect(resolveCryptoAsset({ asset: 'BITCOIN', network: 'BTC' }).ticker).toBe('BTC');
    expect(resolveCryptoAsset({ asset: 'SOLA NA', label: 'Solana', network: 'SOL' }).ticker).toBe('SOL');
    expect(resolveCryptoAsset({ asset: 'BNB CHAIN', label: 'BNB smart chain', network: 'BNB' }).ticker).toBe('BNB');
    expect(resolveCryptoAsset({ asset: 'USDC COIN', label: 'USDC ERC20', network: 'ERC20' }).ticker).toBe('USDC');
    expect(resolveCryptoAsset({ asset: 'ETHEREUM', label: 'Ethereum ERC20', network: 'ERC20' }).ticker).toBe('ETH');
    expect(resolveCryptoAsset({ asset: 'TRON', label: 'TRON', network: 'TRX' }).ticker).toBe('TRX');
    expect(resolveCryptoAsset({ asset: 'USDT', label: 'Tether (USDT) - Trc20', network: 'Trc20' }).ticker).toBe('USDT');
    expect(resolveCryptoAsset({ asset: 'XRP', label: 'XRP', network: 'XRP' }).ticker).toBe('XRP');
  });

  it('keeps Toncoin as the canonical name when a provider uses its legacy Gram label', () => {
    const resolved = resolveCryptoAsset({ label: 'Gram (prev. Toncoin)', network: 'TON' });
    expect(resolved.ticker).toBe('TON');
    expect(resolved.name).toBe('Toncoin');
    expect(cryptoAssetTitle(resolved)).toBe('Toncoin (TON)');
  });

  it('prefers the asset over the network: USDT on TRC20 is USDT, not TRX', () => {
    const resolved = resolveCryptoAsset({ asset: 'USDT', network: 'TRC20' });
    expect(resolved.ticker).toBe('USDT');
    expect(resolved.known).toBe(true);
  });

  it('reads "SOLA NA" as Solana only by compact name match, never by loose substring', () => {
    // Compacting "SOLA NA" gives SOLANA, which is the coin's name — a real match.
    expect(resolveCryptoAsset({ asset: 'SOLA NA' }).ticker).toBe('SOL');
    // "SOLO" is NOT Solana: substring matching would have wrongly matched it.
    expect(resolveCryptoAsset({ asset: 'SOLO' }).known).toBe(false);
    // The wallet's real network (SOL) identifies it even without the name.
    expect(resolveCryptoAsset({ asset: 'ZZZ', network: 'SOL' }).ticker).toBe('SOL');
  });

  it('BITCOIN CASH beats the shorter BITCOIN alias', () => {
    expect(resolveCryptoAsset({ asset: 'BITCOIN CASH' }).ticker).toBe('BCH');
    expect(resolveCryptoAsset({ asset: 'BITCOIN' }).ticker).toBe('BTC');
  });

  it('resolves every live wallet to a coin with an icon file on disk', () => {
    const live = [
      { asset: 'BITCOIN', network: 'BTC' },
      { asset: 'SOLA NA', network: 'SOL' },
      { asset: 'BNB CHAIN', network: 'BNB' },
      { asset: 'XRP', network: 'XRP' },
      { asset: 'TRON', network: 'TRX' },
      { asset: 'USDT', network: 'Trc20' },
      { asset: 'USDC COIN', network: 'ERC20' },
      { asset: 'ETHEREUM', network: 'ERC20' },
    ];
    for (const wallet of live) {
      const coin = resolveCryptoAsset(wallet);
      expect(coin.known, `${wallet.asset} should resolve`).toBe(true);
      expect(coin.icon).toBe(`/crypto-icons/${coin.ticker.toLowerCase()}.svg`);
      expect(existsSync(resolve(process.cwd(), 'public', coin.icon.replace(/^\//, ''))), `missing ${coin.icon}`).toBe(true);
    }
  });

  it('every registry entry ships its icon file', () => {
    for (const asset of CRYPTO_ASSETS) {
      expect(asset.icon).toBe(`/crypto-icons/${asset.ticker.toLowerCase()}.svg`);
      expect(existsSync(resolve(process.cwd(), 'public', asset.icon.replace(/^\//, ''))), `missing ${asset.icon}`).toBe(true);
    }
  });

  it('unknown coins keep a readable label and the generic fallback icon', () => {
    const unknown = resolveCryptoAsset({ asset: 'MYSTERY', label: 'Mystery Coin', network: 'XYZ' });
    expect(unknown.known).toBe(false);
    expect(unknown.ticker).toBe('MYSTERY');
    expect(unknown.icon).toBe(CRYPTO_FALLBACK_ICON);
  });
});

describe('crypto titles always put the precise ticker in front of the customer', () => {
  it('tile titles: Coin (TICKER) and the network only when it adds information', () => {
    const btc = resolveCryptoAsset({ asset: 'BITCOIN', network: 'BTC' });
    expect(cryptoAssetTitle(btc, 'BTC')).toBe('Bitcoin (BTC)');

    const usdt = resolveCryptoAsset({ asset: 'USDT', network: 'Trc20' });
    expect(cryptoAssetTitle(usdt, 'Trc20')).toBe('Tether (USDT) · TRC20');

    const sol = resolveCryptoAsset({ asset: 'SOLA NA', network: 'SOL' });
    expect(cryptoAssetTitle(sol, 'SOL')).toBe('Solana (SOL)');

    const xrp = resolveCryptoAsset({ asset: 'XRP', network: 'XRP' });
    expect(cryptoAssetTitle(xrp, 'XRP')).toBe('XRP');

    const eth = resolveCryptoAsset({ asset: 'ETHEREUM', network: 'ERC20' });
    expect(cryptoAssetTitle(eth, 'ERC20')).toBe('Ethereum (ETH) · ERC20');
  });

  it('transfer titles: TICKER (NETWORK) without the redundant same-chain suffix', () => {
    const usdt = resolveCryptoAsset({ asset: 'USDT', network: 'Trc20' });
    expect(cryptoTransferTitle(usdt, 'Trc20')).toBe('USDT (TRC20)');

    const btc = resolveCryptoAsset({ asset: 'BITCOIN', network: 'BTC' });
    expect(cryptoTransferTitle(btc, 'BTC')).toBe('BTC');
  });

  it('send-only copy names the asset and separates a different network', () => {
    const usdt = resolveCryptoAsset({ asset: 'USDT', network: 'Trc20' });
    expect(cryptoSendOnly(usdt, 'Trc20')).toBe('USDT on TRC20');

    const btc = resolveCryptoAsset({ asset: 'BITCOIN', network: 'BTC' });
    expect(cryptoSendOnly(btc, 'BTC')).toBe('BTC');
  });

  it('normalises network casing for display', () => {
    expect(displayCryptoNetwork('Trc20')).toBe('TRC20');
    expect(displayCryptoNetwork('ERC-20')).toBe('ERC20');
    expect(displayCryptoNetwork('bep20')).toBe('BEP20');
    expect(displayCryptoNetwork('BTC')).toBe('BTC');
    expect(displayCryptoNetwork('SOL')).toBe('SOL');
  });

  it('exposes the registry by exact ticker', () => {
    expect(cryptoAssetByTicker('btc')?.name).toBe('Bitcoin');
    expect(cryptoAssetByTicker('USDT')?.name).toBe('Tether');
    expect(cryptoAssetByTicker('nope')).toBeUndefined();
  });
});

describe('the server publishes canonical tickers, titles and coin icons', () => {
  const server = read('server.ts');

  it('resolves each wallet through the shared crypto asset resolver', () => {
    expect(server).toContain('resolveCryptoAsset({ asset: wallet.asset, label: wallet.label, network: wallet.network })');
    expect(server).toContain('cryptoAssetTitle(coin, network)');
    expect(server).toContain('icon: coin.icon');
    expect(server).toContain("iconName: coin.ticker.toLowerCase()");
    expect(server).toContain('ticker: coin.ticker');
  });

  it('writes the canonical identity after the stored-wallet spread so it cannot be overridden', () => {
    const cryptoBlock = server.slice(
      server.indexOf('const coin = resolveCryptoAsset('),
      server.indexOf('const walletId = String(walletRow.id'),
    );
    expect(cryptoBlock.length).toBeGreaterThan(0);
    const pushStart = server.indexOf('methods.push({', server.indexOf('const coin = resolveCryptoAsset('));
    const pushEnd = server.indexOf('});', pushStart);
    const pushed = server.slice(pushStart, pushEnd);
    const spreadAt = pushed.indexOf('...wallet,');
    expect(spreadAt).toBeGreaterThan(-1);
    expect(pushed.indexOf('icon: coin.icon')).toBeGreaterThan(spreadAt);
    expect(pushed.indexOf('name: title')).toBeGreaterThan(spreadAt);
    expect(pushed.indexOf('iconName: coin.ticker.toLowerCase()')).toBeGreaterThan(spreadAt);
  });

  it('never publishes the catalogue card glyph as a crypto row icon', () => {
    const pushStart = server.indexOf('methods.push({', server.indexOf('const coin = resolveCryptoAsset('));
    const pushEnd = server.indexOf('});', pushStart);
    const pushed = server.slice(pushStart, pushEnd);
    expect(pushed).not.toContain('icon: entry.icon');
  });
});

describe('the Funds page resolves coins the same way', () => {
  const funds = read('src/components/FundsView.tsx');

  it('imports the shared resolver and no longer rebuilds labels from raw admin text', () => {
    expect(funds).toContain("from '../data/cryptoAssets'");
    expect(funds).toContain('resolveCryptoAsset(');
    expect(funds).toContain('cryptoAssetTitle(coin');
  });

  it('gives the crypto tile the coin mark instead of the generic payment icon', () => {
    expect(funds).toContain('const cryptoIcon = coin');
    expect(funds).toContain('iconId: isCrypto');
    expect(funds).toContain('PaymentMethodBrandIcon');
    // The icon renderer accepts the coin mark folder as a real asset path.
    expect(funds).toContain("id.startsWith('/crypto-icons/')");
  });

  it('shows the ticker + coin logo in the deposit panel header and send-only copy', () => {
    expect(funds).toContain('cryptoTransferTitle(activeCryptoCoin, activeCryptoNetwork)');
    expect(funds).toContain('cryptoSendOnly(activeCryptoCoin, activeCryptoNetwork)');
    expect(funds).toContain('activeCryptoCoin.known ? activeCryptoCoin.icon : CRYPTO_FALLBACK_ICON');
  });
});
