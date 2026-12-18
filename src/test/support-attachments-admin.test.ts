import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Pins the four requests in this stretch:
 *
 *   1. Live chat carries attachments (image / file / audio) both ways.
 *   2. The admin console can send attachments back to the customer.
 *   3. Payment destinations are editable from the admin page, field by field.
 *   4. A signed-in customer never sees a sign-up or log-in CTA.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('support attachments — server', () => {
  const src = read('server/supportControlPlane.ts');

  it('stores attachments in a dedicated table scoped to a message', () => {
    expect(src).toContain('CREATE TABLE IF NOT EXISTS axi_support_attachments');
    expect(src).toContain('message_id UUID NOT NULL REFERENCES axi_support_messages(id)');
    expect(src).toContain('file_data BYTEA NOT NULL');
  });

  it('sniffs the real file type instead of trusting the declared one', () => {
    // PNG / JPEG / WebP / GIF magic bytes
    expect(src).toContain('137, 80, 78, 71, 13, 10, 26, 10');
    expect(src).toContain("d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff");
    // audio containers
    expect(src).toContain("=== 'WAVE'");
    expect(src).toContain("=== 'OggS'");
    expect(src).toContain("=== 'fLaC'");
    // and rejects anything it cannot identify
    expect(src).toContain('return textAttachment(d, mime, extension)');
    expect(src).toContain('That file type is not supported');
  });

  it('enforces a size ceiling on uploads', () => {
    expect(src).toContain('ATTACHMENT_LIMIT_BYTES = 5 * 1024 * 1024');
  });

  it('lets both the customer and the admin post an attachment', () => {
    // Both message routes accept a raw upload body.
    const customer = src.indexOf("app.post('/api/support/messages'");
    const adminReply = src.indexOf("app.post('/api/admin/support/conversations/:id/reply'");
    expect(src.slice(customer, customer + 600)).toContain('express.raw({');
    expect(src.slice(adminReply, adminReply + 600)).toContain('express.raw({');
    // and both persist it
    expect((src.match(/INSERT INTO axi_support_attachments/g) || []).length).toBe(2);
  });

  it('truncates oversized message text arriving in the header', () => {
    expect(src).toContain("safeText(headerText, 3000)");
  });

  it('serves attachment bytes only to the owner or an administrator', () => {
    const customerRoute = src.slice(src.indexOf("app.get('/api/support/attachments/:id'"));
    expect(customerRoute).toContain('c.user_id=$2');
    const adminRoute = src.slice(src.indexOf("app.get('/api/admin/support/attachments/:id'"));
    expect(adminRoute).toContain('requireAdmin');
    expect(src).toContain("res.setHeader('X-Content-Type-Options', 'nosniff')");
  });

  it('returns attachments alongside messages in both list endpoints', () => {
    expect((src.match(/attachToList\(d, messages\.rows\)/g) || []).length).toBe(2);
  });
});

describe('support attachments — clients', () => {
  it('the customer chat widget attaches and renders files', () => {
    const src = read('src/components/FloatingLiveSupportWidget.tsx');
    expect(src).toContain('X-File-Name');
    expect(src).toContain('X-Message');
    expect(src).toContain('/api/support/attachments/');
    // image preview + audio player + file download
    expect(src).toContain('<img src={`/api/support/attachments/${att.id}`}');
    expect(src).toContain('<audio src={`/api/support/attachments/${att.id}`}');
    expect(src).toContain("att.kind === 'file'");
  });

  it('the admin console can attach a file to a reply and render it', () => {
    const src = read('admin-console/src/App.tsx');
    expect(src).toContain('async function apiUpload(');
    expect(src).toContain('apiUpload(path, token, chatFile, chatReply.trim())');
    expect(src).toContain('/api/admin/support/attachments/');
    expect(src).toContain('Attach screenshot, file or audio');
  });
});

describe('admin payment configuration', () => {
  it('is a structured form rather than a JSON textarea', () => {
    const panel = read('admin-console/src/PaymentSettingsPanel.tsx');
    expect(panel).toContain('BANK_FIELDS');
    expect(panel).toContain("key: 'accountNumber'");
    expect(panel).toContain('wallet.address');
    expect(panel).toContain('Crypto receiving wallets');
    expect(panel).toContain('Instant transfer');
    // No raw JSON editing left on the payments screen.
    const app = read('admin-console/src/App.tsx');
    expect(app).not.toContain('methodsDraft');
    expect(app).toContain('<PaymentSettingsPanel');
  });

  it('saves through the same endpoint the Funds page reads', () => {
    const app = read('admin-console/src/App.tsx');
    expect(app).toContain("api('/api/admin/payment-methods', token, { method: 'POST', body: JSON.stringify({ methods: updated }) })");
    const funds = read('src/components/FundsView.tsx');
    expect(funds).toContain("fetch('/api/payment-methods'");
    // and the customer screen picks the change up quickly
    expect(funds).toContain('}, 7000);');
  });
});

describe('no sign-up or log-in UI inside a session', () => {
  it('the header avatar menu drops the Log in entry', () => {
    const src = read('src/components/Header.tsx');
    expect(src).toContain('function visibleChildren(item: NavItem, signedIn: boolean)');
    expect(src).toContain("child.view !== 'login'");
  });

  it('every "Open account" CTA is conditional on being signed out', () => {
    for (const file of [
      'src/components/axi/HeroSlideshow.tsx',
      'src/components/axi/ReferenceHomeSections.tsx',
      'src/components/axi/ProductLanding.tsx',
      'src/components/HomeView.tsx',
      'src/components/GettingStartedView.tsx',
    ]) {
      const src = read(file);
      expect(src, `${file} should accept signedIn`).toContain('signedIn');
      /*
       * Every "Open account" button must sit inside a signedIn condition. The
       * check walks each occurrence and confirms a `!signedIn` guard precedes it
       * on the same line (these are single-line JSX buttons throughout).
       */
      for (const line of src.split('\n')) {
        if (!/>\s*Open account\s*</.test(line)) continue;
        const gated = /!signedIn/.test(line) || /signedIn\s*\?/.test(line) || /signedIn\s*&&/.test(line);
        expect(gated, `${file} has an ungated "Open account" CTA: ${line.trim().slice(0, 140)}`).toBe(true);
      }
    }
  });

  it('the login screen is not reachable while signed in', () => {
    const app = read('src/App.tsx');
    expect(app).toContain("const SIGNED_OUT_ONLY = new Set(['login'])");
    expect(app).toContain('SIGNED_OUT_ONLY.has(activeTab) && user');
  });

  it('the admin console reads attachments with the bearer token, not a bare <img src>', () => {
    const src = read('admin-console/src/App.tsx');
    /*
     * Admin routes authenticate with Authorization: Bearer. An <img src> or
     * <audio src> cannot send that header, so the console must fetch the bytes
     * itself and hand the UI a blob URL.
     */
    expect(src).toContain('function SupportAttachment');
    expect(src).toContain('Authorization: `Bearer ${token}`');
    expect(src).toContain('URL.createObjectURL(blob)');
    expect(src).toContain('<SupportAttachment key={att.id} attachment={att} token={token} />');
    /* The old inline pattern built a bare URL and rendered it directly. */
    expect(src).not.toContain('const url = `/api/admin/support/attachments/${att.id}`;');
  });
});
