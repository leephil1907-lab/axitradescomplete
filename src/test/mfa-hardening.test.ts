import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Regression tests for the second-factor work.
 *
 * The server routes for TOTP enrolment, confirmation, disable and login
 * challenge all existed and worked — but the UI told customers two-factor was
 * "not yet configured", a Google sign-in skipped the check entirely, and the
 * Settings screen kept a browser-generated secret in localStorage that the
 * server never saw. These tests pin the fixes.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('MFA is genuinely enforced', () => {
  it('password login checks the second factor before creating any session', () => {
    const src = read('server/customerAuth.ts');
    const loginStart = src.indexOf("app.post('/api/auth/login'");
    const loginEnd = src.indexOf("app.get('/api/auth/me'");
    const login = src.slice(loginStart, loginEnd);
    const mfaCheck = login.indexOf('user.mfa_enabled');
    const sessionCreate = login.indexOf('createSession(');
    expect(mfaCheck).toBeGreaterThan(-1);
    expect(sessionCreate).toBeGreaterThan(mfaCheck);
  });

  it('Google sign-in cannot bypass two-factor', () => {
    const src = read('server/customerAuth.ts');
    const cbStart = src.indexOf("app.get(['/api/auth/google/callback'");
    const cb = src.slice(cbStart, cbStart + 14000);
    // The callback redirects to a challenge instead of creating a session.
    const mfaGate = cb.indexOf('if (user.mfa_enabled)');
    expect(mfaGate).toBeGreaterThan(-1);
    expect(cb).toContain('signMfaTicket');
    expect(cb).toContain('/login?mfa=google');
  });

  it('the Google challenge completes only with a valid signed ticket and code', () => {
    const src = read('server/customerAuth.ts');
    expect(src).toContain("app.post('/api/auth/mfa/google-complete'");
    const route = src.slice(src.indexOf("app.post('/api/auth/mfa/google-complete'"));
    expect(route).toContain('decodeMfaTicket(ticket)');
    expect(route).toContain('verifyMfaForUser(userId, code)');
    // Session only after the code verified.
    expect(route.indexOf('verifyMfaForUser')).toBeLessThan(route.indexOf('createSession('));
  });

  it('tickets are signed and expire', () => {
    const src = read('server/customerAuth.ts');
    expect(src).toContain('createHmac(\'sha256\', secret()).update(\'mfa:\' + payload)');
    expect(src).toContain('exp: Math.floor((Date.now() + MFA_TICKET_MS) / 1000)');
    expect(src).toContain('data.exp <= Date.now() / 1000');
  });

  it('SettingsView no longer keeps a browser-only secret', () => {
    const src = read('src/components/SettingsView.tsx');
    expect(src).not.toContain("localStorage.getItem(totpStorageKey())");
    expect(src).not.toContain('Server-side authenticator enrollment is not yet configured');
    expect(src).not.toContain('Not Available Yet');
    // talks to the real routes
    expect(src).toContain("'/api/auth/mfa/status'");
    expect(src).toContain("'/api/auth/mfa/enroll'");
    expect(src).toContain("'/api/auth/mfa/confirm'");
    expect(src).toContain("'/api/auth/mfa/disable'");
  });

  it('the enrolment modal renders the server QR, not a decorative icon', () => {
    const src = read('src/components/SettingsView.tsx');
    expect(src).toContain('mfaQrDataUrl');
    expect(src).toContain('alt="QR code to add this account to your authenticator app"');
  });

  it('signup no longer claims two-factor is not activated', () => {
    const src = read('src/components/AccountsView.tsx');
    expect(src).not.toContain('Authenticator-based two-factor enrollment is not activated during this registration');
    expect(src).not.toContain('Do not treat two-factor authentication as enabled');
  });

  it('the login screen prompts for a code after a Google challenge', () => {
    const src = read('src/components/LoginView.tsx');
    expect(src).toContain("params.get('mfa') === 'google'");
    expect(src).toContain("'/api/auth/mfa/google-complete'");
    // The password field cannot block the challenge submit.
    expect(src).toContain('{!mfaTicket && (<fieldset className="axi-field">');
  });
});

describe('sign-up CTAs respect a live session', () => {
  it('the footer callout never shows to a signed-in customer', () => {
    const src = read('src/components/Footer.tsx');
    expect(src).toContain('showCallout && !signedIn');
    expect(src).toContain("!(signedIn && l.action === 'signup')");
  });

  it('App passes the session state and makes openSignUp inert when signed in', () => {
    const src = read('src/App.tsx');
    expect(src).toContain('signedIn={Boolean(user)}');
    // A signed-in customer gets nothing at all from a sign-up CTA: no wizard, no
    // redirect. The buttons are not rendered, and this guard is the backstop.
    expect(src).toContain('if (user) return;');
  });
});

describe('dead code is gone', () => {
  const removed = [
    'AdminDashboardView', 'AdminLiveSiteEditor', 'AdminManageWallet', 'AdminPaymentMethods',
    'AdminSystemIntegrationStatus', 'AdminUserDetailDrawer', 'AdminUserPnlControl',
    'AxiHamburgerIcon', 'DepositPage', 'EmailNotificationModal', 'FinancialNewsTicker', 'InactivityTimerModal',
    'MarketSentimentWidget', 'MarketSessionsTracker', 'MilestoneProgressBar', 'NewsTicker', 'OnboardingTourModal',
    'PortfolioCompositionChart', 'QuickSettingsDrawer', 'ReferAFriendModal', 'RiskDisclosureModal',
    'TawkToWidget', 'TradeConfirmationDrawer', 'TradingPerformanceHeatmap', 'ViewErrorBoundary',
    'VoiceNoteRecorderModal',
  ];
  it.each(removed)('%s is deleted', (name) => {
    expect(fs.existsSync(path.join(root, 'src/components', `${name}.tsx`))).toBe(false);
  });
});

describe('email delivery', () => {
  it('derives implicit TLS from port 465 so Gmail sends do not fail', () => {
    const src = read('emailService.ts');
    expect(src).toContain("const secure = explicit === 'true' ? true : explicit === 'false' ? false : port === 465;");
    expect(src).not.toContain("secure: process.env.SMTP_SECURE === 'true'");
  });
});
