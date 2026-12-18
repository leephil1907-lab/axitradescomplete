import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

describe('site-wide visual and upload contracts', () => {
  it('uses the self-hosted Axi Saans family throughout the public app', () => {
    const css = read('src/index.css');
    const tailwind = read('tailwind.config.js');
    const main = read('src/main.tsx');
    for (const source of [css, tailwind]) {
      expect(source).not.toMatch(/Inter Variable|Manrope|JetBrains Mono|DM Mono/);
    }
    expect(css).toContain("--font-sans: 'Axi Saans', sans-serif");
    expect(css).toContain("--font-display: 'Axi Saans', sans-serif");
    expect(css).toContain("--font-mono: 'Axi Saans', sans-serif");
    expect(css).toContain("url('/fonts/AxiSaansVF.woff2')");
    expect(main).not.toContain('@fontsource');
  });

  it('uses the same family in the admin console without a third-party font request', () => {
    const css = read('admin-console/src/admin.css');
    expect(css).not.toContain('fonts.googleapis.com');
    expect(css).not.toMatch(/Manrope|Inter Variable|JetBrains Mono|DM Mono/);
    expect(css).toContain("font-family:'Axi Saans',sans-serif");
    expect(css).toContain("url('/fonts/AxiSaansVF.woff2')");
  });

  it('keeps cinematic Framer Motion transitions and a reduced-motion path', () => {
    const hero = read('src/components/axi/HeroSlideshow.tsx');
    const css = read('src/index.css');
    expect(hero).toContain('AnimatePresence');
    expect(hero).toContain('data-motion="cinematic"');
    expect(hero).toContain("scale: reduced ? 1 : 1.04");
    expect(hero).toContain("filter: 'blur(6px)'");
    expect(hero).toContain('exit=');
    expect(css).toContain(".campaign-scene[data-active='true']");
    expect(css).toContain('.campaign-scene {\n    transform: none !important;');
  });

  it('permits attachment metadata through cross-origin admin preflight', () => {
    const server = read('server.ts');
    expect(server).toContain('X-File-Name,X-File-Type,X-Message');
    expect(server).toContain('Access-Control-Allow-Headers');
  });

  it('keeps CoinGecko fallback rate limits, freshness, and attribution explicit', () => {
    const server = read('server.ts');
    const feed = read('src/services/liveMarketFeed.ts');
    const attribution = read('src/components/MarketDataAttribution.tsx');
    expect(server).toContain('COINGECKO_KEYLESS_REFRESH_MS = 65_000');
    expect(server).toContain('Object.assign(current, coinGeckoMarketState(');
    expect(server).toContain('coinGeckoRateLimitedUntil');
    expect(server).toContain('error.status === 429');
    expect(server).toContain('coinGeckoAuthMode');
    expect(server).toContain('coinGeckoLastErrorAt');
    expect(server).not.toContain('Current CoinGecko plans require a demo or pro API key');
    expect(feed).toContain('private maxAgeFor');
    expect(attribution).toContain('Price data provided by CoinGecko');
    expect(attribution).toContain('https://www.coingecko.com/en/api');
    expect(attribution).not.toContain('/coingecko-logo.png');
    expect(attribution).toContain('symbols');
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/coingecko-logo.png'))).toBe(false);
  });

  it('uses the same raw upload metadata contract in both chat clients', () => {
    for (const file of ['src/components/FloatingLiveSupportWidget.tsx', 'admin-console/src/App.tsx']) {
      const source = read(file);
      expect(source).toContain("'Content-Type': 'application/octet-stream'");
      expect(source).toContain("'X-File-Type'");
      expect(source).toContain("'X-File-Name'");
    }
    const support = read('server/supportControlPlane.ts');
    expect(support.match(/limit: ATTACHMENT_LIMIT_BYTES/g)).toHaveLength(2);
  });
});
