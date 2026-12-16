import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PAYMENT_CATALOG,
  PAYMENT_REGIONS,
  GLOBAL_FIRST_ORDER,
  catalogEntry,
  resolveCatalogId,
  PAYMENT_REGION_LABELS,
} from '../data/paymentCatalog';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('global payment catalogue mirrors the six Axi regions', () => {
  it('covers every region Axi publishes a deposit table for', () => {
    expect(PAYMENT_REGIONS).toEqual([
      'africa', 'asia', 'europe', 'latin-america', 'middle-east-north-africa', 'north-america',
    ]);
    expect(Object.keys(PAYMENT_REGION_LABELS)).toHaveLength(6);
  });

  it('lists the methods Axi lists for Africa', () => {
    const africa = PAYMENT_CATALOG.filter(e => e.regions.includes('africa')).map(e => e.name);
    expect(africa).toEqual(expect.arrayContaining([
      'Credit/Debit Card', 'PayPal', 'International Bank Transfer', 'Local Mobile Money',
      'Skrill', 'Neteller', 'Astropay', 'Crypto',
    ]));
  });

  it('includes local rails for Asia, Europe and Latin America', () => {
    const asia = PAYMENT_CATALOG.filter(e => e.regions.includes('asia')).map(e => e.id);
    expect(asia).toEqual(expect.arrayContaining(['fasapay', 'alipay', 'qr-hk', 'local-bank-cny', 'local-bank-thb']));
    expect(PAYMENT_CATALOG.filter(e => e.regions.includes('europe')).map(e => e.id)).toContain('p24');
    expect(PAYMENT_CATALOG.filter(e => e.regions.includes('latin-america')).map(e => e.id))
      .toEqual(expect.arrayContaining(['pix', 'ted', 'boleto']));
  });

  it('every entry carries Axi limits, timing and a brand asset that exists on disk', () => {
    for (const entry of PAYMENT_CATALOG) {
      expect(entry.minDeposit).toMatch(/^[A-Z]{3} [\d,]+$/);
      expect(entry.maxDeposit).toMatch(/^[A-Z]{3} [\d,]+$/);
      expect(entry.timeToAccount.length).toBeGreaterThan(0);
      expect(entry.fees).toBe('Free');
      expect(entry.icon.startsWith('/payment-methods/')).toBe(true);
      // The icon is served from public/, so the file has to be there or the
      // tile falls back to a generic placeholder in production.
      const onDisk = resolve(process.cwd(), 'public', entry.icon.replace(/^\//, ''));
      expect(existsSync(onDisk), `missing icon ${entry.icon}`).toBe(true);
    }
  });

  it('has no invented receiving account: only names, limits and assets are in the catalogue', () => {
    for (const entry of PAYMENT_CATALOG) {
      const serialised = JSON.stringify(entry);
      expect(serialised).not.toMatch(/accountNumber|walletAddress|swiftBic|"address"/);
    }
  });

  it('resolves legacy method ids onto catalogue entries', () => {
    expect(resolveCatalogId('bank_wire')).toBe('bank-transfer');
    expect(resolveCatalogId('bankTransfer')).toBe('bank-transfer');
    expect(catalogEntry('bank_instant')?.name).toBe('International Bank Transfer');
    expect(catalogEntry('crypto')?.category).toBe('crypto');
  });

  it('orders the global-first list with every catalogue id present exactly once', () => {
    expect(new Set(GLOBAL_FIRST_ORDER).size).toBe(GLOBAL_FIRST_ORDER.length);
    for (const entry of PAYMENT_CATALOG) {
      expect(GLOBAL_FIRST_ORDER).toContain(entry.id);
    }
  });
});

describe('the server joins the catalogue with admin configuration', () => {
  const server = read('server.ts');

  it('offers a customer a method only when it is enabled and has a destination', () => {
    expect(server).toContain('hasDestination');
    expect(server).toContain("if (!enabled || !hasDestination(entry, st)) continue;");
  });

  it('publishes every independently configured crypto wallet with the address field DepositPage reads', () => {
    expect(server).toContain("const walletRows = rows.filter((row:any) => row.method_type === 'crypto');");
    expect(server).toContain('for (const walletRow of walletRows)');
    expect(server).toContain('walletAddress: address');
    expect(server).toContain('if (!walletRow.enabled || !hasDestination(entry, wallet)) continue;');
    expect(server).not.toContain('const match = wallets.find((row:any) => row.enabled) || wallets[0];');
  });

  it('accepts the stored walletAddress alias as a valid crypto destination', () => {
    expect(server).toContain("String(st.address || st.walletAddress || '').trim()");
  });

  it('never treats card as configured without Stripe keys', () => {
    // The gate moved into stripeKeysConfigured(): it still requires the secret
    // key AND a publishable key, but now accepts either the runtime
    // STRIPE_PUBLISHABLE_KEY or the build-time VITE_STRIPE_PUBLISHABLE_KEY.
    expect(server).toContain("if (entry.category === 'card') return stripeKeysConfigured();");
    expect(server).toContain("return Boolean(process.env.STRIPE_SECRET_KEY && getStripePublishableKey());");
    expect(server).toContain("return String(process.env.VITE_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || '').trim();");
    expect(server).not.toContain("entry.category === 'card') return Boolean(process.env.STRIPE_SECRET_KEY && process.env.VITE_STRIPE_PUBLISHABLE_KEY);");
  });

  it('persists the catalogue blob under its own method_type', () => {
    const pg = read('server/postgres.ts');
    expect(pg).toContain("'paymentCatalog','paymentCatalog'");
  });

  it('returns the saved catalogue to the admin editor', () => {
    expect(server).toContain('paymentCatalog: catalogSaved');
  });
});

describe('the admin console exposes the global list', () => {
  const panel = read('admin-console/src/GlobalPaymentCatalogPanel.tsx');
  const app = read('admin-console/src/App.tsx');

  it('is mounted in the payment setup screen', () => {
    expect(app).toContain('GlobalPaymentCatalogPanel');
    expect(app).toContain('<GlobalPaymentCatalogPanel methods={methods}');
  });

  it('has region filters and a save bar', () => {
    expect(panel).toContain('PAYMENT_REGIONS');
    expect(panel).toContain('Save global payment list');
    expect(panel).toContain('Switch a method on and fill in where the money should go.');
  });

  /*
   * Saving the global list (e.g. switching Card on) must never rebuild the
   * crypto wallet list. PAYMENT_CATALOG has a single `crypto` entry while the
   * live wallets are several rows; synthesising `next.crypto` from the catalogue
   * produced one malformed wallet and the server sync then deleted the real
   * BTC/USDT/ETH/USDC rows. The panel carries `methods.crypto` over unchanged.
   */
  it('does not rebuild the crypto wallet list from the single catalogue entry', () => {
    expect(panel).not.toContain('next.crypto = wallets');
    expect(panel).not.toContain("id: `crypto-${entry.id}`");
    expect(panel).toContain('Do NOT rebuild `crypto` from this panel');
  });

  it('the server leaves wallets alone when a save payload carries no crypto key', () => {
    const pg = read('server/postgres.ts');
    expect(pg).toContain('const hasCryptoPayload=');
    expect(pg).toContain('if(hasCryptoPayload){');
    // The wipe path still exists for an explicit empty array, but is guarded.
    expect(pg).toContain('DELETE FROM axi_payment_methods WHERE method_type=');
  });
});

describe('withdrawal requests reach the administrator', () => {
  const cp = read('server/controlPlane.ts');
  const admin = read('admin-console/src/App.tsx');
  const ops = read('server/postgresOperational.ts');

  it('records the customer KYC status on the request for the reviewer', () => {
    expect(cp).toContain('kyc_status');
    expect(admin).toContain('KYC: {String(r.kyc_status)');
  });

  it('shows the full destination, not just one field', () => {
    expect(admin).toContain('destLines');
    expect(admin).toContain('d.bankName');
    expect(admin).toContain('d.walletEmail');
  });

  it('lets the administrator approve or decline', () => {
    expect(admin).toContain('/approve');
    expect(admin).toContain('/reject');
    expect(admin).toContain('>Approve<');
    expect(admin).toContain('>Decline<');
  });

  it('surfaces the decision back to the customer in their transactions', () => {
    expect(ops).toContain('axi_withdrawal_records');
    expect(ops).toContain('Approved — processing');
    expect(ops).toContain('Declined — balance returned');
  });
});
