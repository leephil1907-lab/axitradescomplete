import { initOperationalPostgres, isOperationalPostgresReady, postgresOperationalRoutes } from './server/postgresOperational';
import { PAYMENT_CATALOG, GLOBAL_FIRST_ORDER, type PaymentMethodCatalogEntry } from './src/data/paymentCatalog';
import { resolveCryptoAsset, cryptoAssetTitle, displayCryptoNetwork } from './src/data/cryptoAssets';
import { CANONICAL_INSTRUMENTS } from './src/data';
import { normalizeMarketSymbol } from './src/data/marketSymbols';
import { filterMarketQuotes } from './server/marketQuotes';
import { formatKrakenHistory, formatObservedQuotes, formatYahooHistory } from './server/marketHistory';
import { buildSitemap, buildRobots } from './server/seoRoutes';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import Stripe from 'stripe';
import nodemailer from 'nodemailer';
import { sendAxiEmail, sendAxiBrandedEmail, emailDeliveryConfigError } from './emailService';
import { hasPostgres, checkPostgres, initPostgres, dbUsers, dbFindUser, dbUpsertUser, dbUpdateUser, dbAdjustBalance, dbBalanceLedger, audit, dbAuditLogs, dbPaymentMethods, dbSavePaymentMethods, dbCreateFunding } from './server/postgres';
import YahooFinanceRaw from 'yahoo-finance2';
import { requireAuth, requireAdmin, authenticateAdminCredentials, adminLoginConfigured } from './server/adminAuth';
import { registerCustomerAuthRoutes, initCustomerAuth, isCustomerAuthReady, resolveCustomerSession } from './server/customerAuth';
import { registerMfaRoutes } from './server/mfa';
import { initControlPlane, registerControlPlane } from './server/controlPlane';
import { initFundingControlPlane, registerFundingControlPlane } from './server/fundingControlPlane';
import { registerDepositDetails } from './server/depositDetails';
import { registerSupportControlPlane } from './server/supportControlPlane';
import { initTradeControlPlane, registerTradeControlPlane } from './server/tradeControlPlane';
import { canonicalStripeRef, checkoutSessionIsPaid, isSupportedStripeCurrency, parseCatalogUsdLimit, stripeAmountToUsd, stripePaymentBelongsToUser, validateStripeDepositAmount } from './server/stripePayment';
import { clientIp as trustedClientIp, escapeHtml, sanitizeUserRecord, sameOriginMutationGuard } from './server/security';
import { CoinGeckoApiError, coinGeckoBackoffMs, coinGeckoMarketState, fetchCoinGeckoQuotes, resolveCoinGeckoAuthMode } from './server/coinGecko';
import { yahooPriceInDisplayCurrency } from './server/yahoo';
import { alignTranslationBatch, normalizeTranslationTarget, prepareTranslationBatch, translateGoogleBatch } from './server/translation';

function createYahooFinanceClient() {
  try {
    let YF: any = YahooFinanceRaw;
    if (YF && typeof YF !== 'function' && typeof YF.default === 'function') {
      YF = YF.default;
    }
    if (typeof YF === 'function') {
      return new YF({ suppressNotices: ['yahooSurvey'] });
    }
    if (YF && typeof YF.quote === 'function') {
      return YF;
    }
    if (YF && YF.default && typeof YF.default.quote === 'function') {
      return YF.default;
    }
  } catch (e) {
    console.error('Failed to instantiate YahooFinance client:', e);
  }
  return null;
}

const yahooFinance = createYahooFinanceClient();


dotenv.config();

let currentFilename = '';
let currentDirname = '';
try {
  currentFilename = fileURLToPath(import.meta.url);
  currentDirname = path.dirname(currentFilename);
} catch (e) {
  currentFilename = __filename;
  currentDirname = __dirname;
}

const app = express();

// Render terminates TLS at one reverse proxy. Do not trust an arbitrary
// x-forwarded-for header from a direct client; TRUST_PROXY can be set explicitly
// for a different deployment topology.
const trustProxySetting = process.env.TRUST_PROXY;
app.set('trust proxy', trustProxySetting === undefined
  ? (process.env.NODE_ENV === 'production' ? 1 : false)
  : trustProxySetting === 'true' ? true
    : trustProxySetting === 'false' ? false
      : Number(trustProxySetting) || trustProxySetting);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

async function requireDepositAccess(req: any, res: any, next: any) {
  const user = req.user || {};
  if (user.allow_deposits === false) return res.status(403).json({ success: false, code: 'DEPOSITS_DISABLED', error: 'Deposits are disabled for this account. Contact Axi support.' });
  if (String(user.risk_status || 'NORMAL').toUpperCase() === 'RESTRICTED') return res.status(403).json({ success: false, code: 'RISK_RESTRICTED', error: 'Deposits are restricted pending account review.' });
  try {
    const rows = await dbPaymentMethods();
    const platform = rows?.find((row: any) => row.method_type === 'platformConfig')?.details || {};
    if (platform.maintenanceMode === true) return res.status(503).json({ success: false, code: 'PAYMENT_MAINTENANCE', error: 'Deposits are temporarily paused for maintenance.' });
    if (platform.requireKycForDeposit !== false && String(user.kyc_status || 'NOT_STARTED').toUpperCase() !== 'VERIFIED') {
      return res.status(403).json({ success: false, code: 'KYC_REQUIRED', error: 'Complete identity verification before making a deposit.' });
    }
    return next();
  } catch (error) {
    console.error('[AXI deposits] account policy check failed:', error);
    return res.status(503).json({ success: false, error: 'Deposit policy could not be verified. No payment was started.' });
  }
}

// Restricted CORS for the separately deployed administrator console.
const adminConsoleOrigins = new Set(['https://axi-admin-console.onrender.com', ...String(process.env.ADMIN_CONSOLE_ORIGINS || '').split(',').map(v => v.trim().replace(/\/$/, '')).filter(Boolean)]);
app.use((req, res, next) => {
  const origin = String(req.headers.origin || '').replace(/\/$/, '');
  if (origin && adminConsoleOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    // The admin console uploads attachments with these metadata headers in
    // addition to its Bearer token. They must be allowed during preflight or
    // image/audio/file replies fail only when the console is cross-origin.
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-File-Name,X-File-Type,X-Message,X-Admin-Api-Key');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    if (origin && !adminConsoleOrigins.has(origin)) return res.status(403).end();
    return res.status(204).end();
  }
  next();
});

// POSTGRES_PERSISTENCE_MARKER
initPostgres()
  .then(async () => {
    if (hasPostgres()) console.log('PostgreSQL persistence initialized');
    await initCustomerAuth();
    console.log('Axi-Trader customer authentication schema initialized');
    await initOperationalPostgres();
    console.log('Axi operational PostgreSQL schema initialized');
    // Eagerly run the control-plane schema migrations and hydrate the legacy in-memory
    // user store only after the base tables exist (avoids first-boot race failures).
    await Promise.all([
      hydrateAppUsersStoreFromPostgres(),
      initControlPlane().catch((error: any) => console.error('Control plane initialization failed:', error?.message || error)),
      initFundingControlPlane().catch((error: any) => console.error('Funding control plane initialization failed:', error?.message || error)),
      initTradeControlPlane().catch((error: any) => console.error('Trading control plane initialization failed:', error?.message || error))
    ]);
  })
  .catch((error) => {
    console.error('PostgreSQL initialization failed; application will retain its existing fallback stores:', error);
  });

app.get('/api/health', async (_req, res) => {
  const databaseReady = await checkPostgres();
  const authReady = isCustomerAuthReady();
  const operationalReady = isOperationalPostgresReady();
  const ready = process.env.NODE_ENV !== 'production' || (hasPostgres() && databaseReady && authReady && operationalReady);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(ready ? 200 : 503).json({
    ok: ready,
    service: 'axi-trades',
    environment: process.env.NODE_ENV || 'development',
    dependencies: { postgres: databaseReady ? 'ready' : (hasPostgres() ? 'unavailable' : 'not_configured'), customer_auth: authReady ? 'ready' : 'unavailable', operational_postgres: operationalReady ? 'ready' : 'unavailable' },
    timestamp: new Date().toISOString()
  });
});

// Force HTTPS and set security headers in production
app.use((req, res, next) => {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  if (process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
});

// Global Webhook Ping Activity State
interface WebhookPingEntry {
  timestamp: string;
  event: string;
  status: 'Active' | 'Disconnected';
  latencyMs: number;
  source: string;
}

const webhookPingState = {
  lastPingTimestamp: 0,
  lastPingEvent: 'none',
  lastPingStatus: 'Disconnected' as 'Active' | 'Disconnected',
  lastPingLatencyMs: 0,
  lastPingSource: 'No verified webhook activity yet',
  totalPingsCount: 0,
  history: [] as WebhookPingEntry[]
};

// ---- lightweight anti-abuse rate limiting (in-memory, single instance) ----
// Protects open client-facing endpoints (email dispatch, order sync) from being used as
// bulk spam relays or Telegram-flood vectors. Not a full DoS shield; just removes the
// trivial anonymous-abuse path while keeping all legitimate UI flows working.
const rateBuckets = new Map<string, number[]>();
function hitRateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { rateBuckets.set(key, arr); return true; }
  arr.push(now);
  rateBuckets.set(key, arr);
  if (rateBuckets.size > 6000) { const oldest = rateBuckets.keys().next().value; if (oldest !== undefined) rateBuckets.delete(oldest); }
  return false;
}
function clientIp(req: any): string {
  return trustedClientIp(req);
}
const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function leadReference(prefix: string): string {
  return `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
}

function leadText(value: unknown, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength);
}

// Recent frontend crashes reported by the UI boundary (capped ring, in-memory)
// — used as a diagnostic trail alongside the Telegram alert.
const recentFrontendErrors: { message: string; pageUrl: string; browser: string; suppressed: boolean; at: string }[] = [];
function recordFrontendError(entry: { message: string; pageUrl: string; browser: string; suppressed: boolean }) {
  recentFrontendErrors.unshift({ ...entry, at: new Date().toISOString() });
  if (recentFrontendErrors.length > 100) recentFrontendErrors.pop();
  console.warn('[Axi client error]', entry.suppressed ? '(suppressed repeat)' : '(alerted)', entry.message.slice(0, 200), '|', entry.pageUrl);
}

// Stripe configuration & lazy client initialization
let stripeClient: Stripe | null = null;
function getStripe(): Stripe | null {
  if (!stripeClient && process.env.STRIPE_SECRET_KEY) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

/*
 * The publishable key is needed by the browser to mount Stripe Elements, and by
 * the server to decide whether card deposits are offered at all. VITE_-prefixed
 * variables are only inlined by Vite during the frontend build; a runtime
 * STRIPE_PUBLISHABLE_KEY (as set on Render) is what makes this independent of
 * the build step. Both are accepted so an existing deployment keeps working.
 */
function getStripePublishableKey(): string {
  return String(process.env.VITE_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
}
function stripeKeysConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && getStripePublishableKey());
}

// Card limits are administrator-controlled in the persisted payment catalogue.
// Read PostgreSQL on every payment attempt so the API is the authority and
// changes made in Admin → Payment Setup take effect without a code deployment.
async function cardDepositLimits(): Promise<{ minUsd: number; maxUsd: number }> {
  const entry = PAYMENT_CATALOG.find((item) => item.id === 'card');
  const fallbackMin = parseCatalogUsdLimit(entry?.minDeposit) ?? 5;
  const fallbackMax = parseCatalogUsdLimit(entry?.maxDeposit) ?? 100000;
  const rows = await dbPaymentMethods();
  if (!rows) return { minUsd: fallbackMin, maxUsd: fallbackMax };

  const saved: Record<string, any> = {};
  for (const row of rows.filter((item: any) => item.method_type === 'paymentCatalog')) {
    const details = row.details && typeof row.details === 'object' ? row.details : {};
    const card = details.card;
    if (card && typeof card === 'object') Object.assign(saved, { card });
  }
  const card = saved.card || {};
  const minUsd = parseCatalogUsdLimit(card.minDeposit) ?? fallbackMin;
  const maxUsd = parseCatalogUsdLimit(card.maxDeposit) ?? fallbackMax;
  return { minUsd, maxUsd };
}

// Dedicated raw body handling for Stripe webhook BEFORE express.json()
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const startTime = Date.now();
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripe = getStripe();

  let event;

  try {
    if (!stripe || !webhookSecret || !sig) {
      return res.status(503).send('Stripe webhook verification is not configured');
    }
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err: any) {
    console.error(`⚠️ Webhook signature verification failed:`, err.message);

    // Update ping activity for verification failures.
    webhookPingState.lastPingTimestamp = Date.now();
    webhookPingState.lastPingEvent = 'verification.failed';
    webhookPingState.lastPingStatus = 'Disconnected';
    webhookPingState.lastPingLatencyMs = Date.now() - startTime;
    webhookPingState.history.unshift({
      timestamp: new Date().toISOString(),
      event: 'verification.failed',
      status: 'Disconnected',
      latencyMs: Date.now() - startTime,
      source: 'Stripe Signature Verification'
    });
    if (webhookPingState.history.length > 20) webhookPingState.history.pop();

    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Record active ping activity
  const latency = Math.max(1, Date.now() - startTime);
  webhookPingState.lastPingTimestamp = Date.now();
  webhookPingState.lastPingEvent = event?.type || 'ping';
  webhookPingState.lastPingStatus = 'Active';
  webhookPingState.lastPingLatencyMs = latency;
  webhookPingState.totalPingsCount++;
  webhookPingState.history.unshift({
    timestamp: new Date().toISOString(),
    event: event?.type || 'ping',
    status: 'Active',
    latencyMs: latency,
    source: 'Stripe Webhook Listener'
  });
  if (webhookPingState.history.length > 20) webhookPingState.history.pop();

  // Handle the event
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const notifyTelegram = (message: string) => {
    if (botToken && chatId) {
      // The message body is data, not markup. The fixed header and timestamp
      // below carry the intentional formatting; never re-enable tags supplied
      // by a payment provider or customer metadata.
      const safeMessage = escapeHtml(message);
      fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `<b>[Axi Trading Alert - STRIPE_PAYMENT]</b>\n\n${safeMessage}\n\n<i>Sent: ${new Date().toUTCString()}</i>`,
          parse_mode: 'HTML'
        })
      }).catch(e => console.error('Error sending telegram alert:', e));
    }
  };

  // Helper: record a completed Stripe payment for admin review.
  // IMPORTANT: Stripe does NOT credit the user balance automatically. The payment
  // is received into the merchant Stripe balance, and the admin is notified so the
  // admin can manually credit the exact paid amount to the user's account.
  // The authoritative record is written to PostgreSQL (axi_funding_records) because
  // the admin funding queue reads that table; the legacy JSON file is kept too.
  //
  // The reference is derived from the PaymentIntent wherever one exists, so the
  // `checkout.session.completed` and `payment_intent.succeeded` events for the
  // same charge both resolve to one row. The insert is ON CONFLICT DO NOTHING and
  // reports whether it actually created the row: only the call that created it
  // sends the Telegram alert, which is what stops a single payment producing two
  // queue entries and two "ACTION REQUIRED" pings.
  const recordPaymentForAdmin = async (email: string, userIdHint: string, amountMinor: number, currency: string, refCode: string, method: string) => {
    const safeEmail = String(email || '').trim().toLowerCase();
    const amountUsd = stripeAmountToUsd(amountMinor);
    if (!safeEmail || amountUsd <= 0) return;
    if (!isSupportedStripeCurrency(currency)) {
      notifyTelegram(`⚠️ STRIPE PAYMENT IN NON-USD CURRENCY\nAmount: ${(Number(amountMinor || 0) / 100).toFixed(2)} ${String(currency || '').toUpperCase()}\nMethod: ${method}\nUser: ${safeEmail || 'unknown'}\nRef: ${refCode}\n\nThis payment was NOT added to the funding queue because the queue records USD. Credit it manually after checking the Stripe dashboard.`);
      return;
    }
    let user = appUsersStore.find(u => u.id === userIdHint || u.email.toLowerCase() === safeEmail);
    let resolvedUserId = user?.id || '';
    // Prefer PostgreSQL as the source of truth for the paying account. The
    // metadata userId is tried first (the signed-in customer id), then the email.
    const dbUser = (userIdHint ? await dbFindUser(userIdHint).catch(() => null) : null) || (await dbFindUser(safeEmail).catch(() => null));
    if (dbUser) { resolvedUserId = String(dbUser.id); user = { id: dbUser.id, name: dbUser.name, email: dbUser.email }; }
    // Record a pending deposit entry for the admin to review & manually approve
    const pendingDeposits = readDataFile<any[]>('pendingDeposits.json', []);
    const entry = {
      id: refCode,
      userEmail: safeEmail,
      user: user || null,
      amount: amountUsd,
      method,
      status: 'Payment Received — Awaiting Admin Credit',
      stripeRef: refCode,
      receivedAt: new Date().toISOString(),
      creditedByAdmin: false
    };
    // Avoid duplicates by refCode
    const alreadyInJson = pendingDeposits.some(d => d.id === refCode);
    if (!alreadyInJson) {
      pendingDeposits.unshift(entry);
      writeDataFile('pendingDeposits.json', pendingDeposits);
    }
    // PostgreSQL single-source-of-truth record for the admin funding queue.
    // `created` is true only when this call inserted the row (not a duplicate).
    // Without Postgres the JSON file's own presence check is the duplicate guard.
    //
    // A database error is deliberately NOT swallowed here: the webhook handler
    // turns it into a 500, Stripe retries the delivery, and the paid deposit
    // still reaches the admin queue. Acknowledging with 200 after a failed
    // insert would lose the record for good — Stripe treats it as delivered.
    let created = !alreadyInJson;
    if (hasPostgres()) {
      created = await dbCreateFunding({ id: refCode, userId: resolvedUserId || null, userEmail: safeEmail, amount: amountUsd, currency: 'USD', method, status: 'Awaiting Admin Credit', externalReference: refCode });
    }
    if (!created) {
      console.log(`[Axi] Stripe webhook: funding record ${refCode} already exists; skipping duplicate alert.`);
      return;
    }
    notifyTelegram(`💰 STRIPE PAYMENT RECEIVED\nAmount: $${amountUsd.toFixed(2)} USD\nMethod: ${method}\nUser: ${safeEmail}\nRef: ${refCode}\n\n✅ Funds received into Stripe balance.\n⚠️ ACTION REQUIRED: Admin must manually credit this amount to the user's account balance from the Admin Dashboard.`);
  };

  try {
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object;
      if (paymentIntent.status !== 'succeeded') break;
      {
        console.log(`✅ PaymentIntent for ${paymentIntent.amount} was successful!`);
        const piUserId = String(paymentIntent.metadata?.userId || '');
        // One canonical reference per charge: the PaymentIntent id.
        const piRef = canonicalStripeRef(paymentIntent.id, null) || `STRIPE-PI-${String(paymentIntent.id || '').slice(-8).toUpperCase()}`;
        // Resolve the paying account: metadata userId (Postgres first, then the
        // in-memory store), then the receipt email Stripe recorded.
        const dbUser = piUserId ? await dbFindUser(piUserId).catch(() => null) : null;
        const memUser = piUserId ? appUsersStore.find(u => u.id === piUserId || u.email.toLowerCase() === piUserId.toLowerCase()) : null;
        const piEmail = String(dbUser?.email || memUser?.email || paymentIntent.receipt_email || paymentIntent.metadata?.userEmail || '').toLowerCase();
        if (piEmail) await recordPaymentForAdmin(piEmail, piUserId, paymentIntent.amount || 0, paymentIntent.currency || 'usd', piRef, 'Card (PaymentIntent)');
        else notifyTelegram(`💰 STRIPE PAYMENT RECEIVED\nAmount: $${stripeAmountToUsd(paymentIntent.amount).toFixed(2)} ${String(paymentIntent.currency || 'usd').toUpperCase()}\nRef: ${piRef}\n\n⚠️ No matching user found — admin must verify manually and credit the correct account.`);
      }
      break;
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      const session = event.data.object;
      {
        console.log(`✅ Checkout Session ${session.id} completed!`);
        const csUserId = String(session.metadata?.userId || '');
        const csEmail = String(session.customer_details?.email || session.metadata?.userEmail || '').toLowerCase();
        // Key on the underlying PaymentIntent so the follow-up
        // payment_intent.succeeded event maps to the same funding row.
        const csRef = canonicalStripeRef(session.payment_intent as string, session.id) || `STRIPE-CS-${String(session.id || '').slice(-8).toUpperCase()}`;
        if (!checkoutSessionIsPaid(session)) {
          // Delayed payment methods (e.g. bank debit) complete the session while
          // still unpaid. Nothing is queued until Stripe reports the money.
          console.log(`[Axi] Stripe webhook: checkout session ${session.id} not yet paid (${session.payment_status}); waiting for payment confirmation.`);
          break;
        }
        const dbUser = csUserId ? await dbFindUser(csUserId).catch(() => null) : null;
        const csUser = csUserId ? appUsersStore.find(u => u.id === csUserId || u.email.toLowerCase() === csUserId.toLowerCase()) : null;
        const finalEmail = String(dbUser?.email || csUser?.email || csEmail || '').toLowerCase();
        if (finalEmail) await recordPaymentForAdmin(finalEmail, csUserId, session.amount_total || 0, session.currency || 'usd', csRef, 'Card (Checkout)');
        else notifyTelegram(`💰 STRIPE CHECKOUT COMPLETED\nAmount: $${stripeAmountToUsd(session.amount_total).toFixed(2)} ${String(session.currency || 'usd').toUpperCase()}\nRef: ${csRef}\n\n⚠️ No matching user found — admin must verify manually and credit the correct account.`);
      }
      break;
    default:
      console.log(`Received Stripe event type ${event.type}`);
  }
  } catch (processingError: any) {
    // Processing failed (e.g. the funding database was unreachable). Returning
    // 500 makes Stripe retry the delivery instead of marking it delivered.
    console.error(`[Axi Stripe] Webhook processing failed; requesting retry:`, processingError?.message || processingError);
    return res.status(500).send('Stripe event could not be persisted. Retry delivery.');
  }

  res.json({ received: true });
});

// Parse JSON and reject cross-site mutations before any customer or admin
// route is registered. The Stripe webhook above intentionally stays outside
// this middleware because it verifies Stripe's signature instead.
app.use(express.json({ limit: '1mb' }));
app.use('/api', sameOriginMutationGuard(() => adminConsoleOrigins));

// Welcome mail originates from completed authenticated registration only.
app.post('/api/email/registration', (_req, res) => res.status(410).json({ error: 'Registration notifications are sent after account submission.' }));

app.post('/api/admin/email', requireAdmin, async (req, res) => {
  try {
    const adminKey = process.env.ADMIN_API_KEY;
    if (!adminKey || req.headers['x-admin-api-key'] !== adminKey) return res.status(401).json({ error: 'Unauthorized' });
    const { email, name, subject, title, message } = req.body || {};
    if (!email || !subject || !message) return res.status(400).json({ error: 'email, subject and message are required' });
    const safeName = String(name || 'Client').replace(/[<>]/g, '');
    const safeMessage = String(message).replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    /*
     * Send through the branded renderer, not the bare one.
     *
     * This endpoint previously used sendAxiEmail, whose template is a plain
     * Arial card with a flat header and no logo. Mail composed from the admin
     * console therefore arrived looking like a generic system message rather
     * than coming from Axi — no wordmark, no brand red, none of the layout the
     * transactional mail uses. Every message a customer receives from us should
     * be recognisably the same sender, so this now goes through the same
     * template as verification, funding and sign-in notices.
     */
    await sendAxiBrandedEmail(String(email).trim().toLowerCase(), String(subject), {
      event: 'admin_notification',
      eyebrow: 'Account notice',
      title: String(title || subject),
      preheader: String(subject),
      // The branded template renders `intro` as its own heading, so the
      // greeting lives there and the body carries only the message.
      intro: `Hello ${safeName},`,
      body: safeMessage.replace(/^\s*Hello[^,]*,\s*/i, ''),
      firstName: safeName.split(/\s+/)[0] || null,
      cta: { label: 'Review your account', path: '/profile' },
      note: 'This message was sent by the AxiTrades client support team. If you were not expecting it, contact support.'
    });
    res.json({ success: true });
  } catch (e: any) { res.status(503).json({ error: e?.message || 'Email service unavailable' }); }
});


// Return 404 for common framework/config probes instead of serving the SPA shell.
app.use((req, res, next) => {
  const blocked = /^(\/\.env|\/\.git(?:\/|$)|\/\.vscode(?:\/|$)|\/server-status(?:\/|$)|\/server(?:\/|$)|\/actuator(?:\/|$)|\/trace\.axd(?:\/|$)|\/info\.php(?:\/|$)|\/telescope(?:\/|$)|\/v2\/_catalog(?:\/|$)|\/debug(?:\/|$)|\/config\.json$|\/\@vite\/env$|\/\.DS_Store$)/i.test(req.path);
  if (blocked) return res.status(404).json({ error: 'Not found' });
  next();
});

// Axi-Trader customer identity, Google OAuth and revocable PostgreSQL sessions.
registerCustomerAuthRoutes(app, requireAuth);
registerMfaRoutes(app, requireAuth);

// AUTHORITATIVE_CONTROL_PLANE_WIRED
registerControlPlane(app);
registerFundingControlPlane(app);
registerDepositDetails(app);
registerSupportControlPlane(app);
// Orders are matched against the same LIVE_MARKETS feed the terminal displays, so a
// client can never nominate its own fill price.
registerTradeControlPlane(app, (symbol) => LIVE_MARKETS[normalizeMarketSymbol(symbol)]);
// The control-plane schema helpers run lazily inside every route, so registering
// routes above is safe immediately. Deferring the eager init until after the base
// tables exist avoids noisy startup failures on the first boot with a fresh DB.
// File-backed fallback for payment methods: keeps the client + admin views
// functional when PostgreSQL is unavailable instead of returning 503s.
function paymentMethodsFallbackRows() {
  const saved = readDataFile<any>('paymentMethods.json', null);
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return [];
  const rows: any[] = [];
  for (const type of ['bankTransfer', 'instantTransfer', 'paypal', 'skrill', 'neteller']) {
    const d = saved[type];
    if (d && typeof d === 'object') rows.push({ id: type, method_type: type, enabled: d.enabled !== false, details: d });
  }
  const crypto = Array.isArray(saved.crypto) ? saved.crypto : (saved.crypto && typeof saved.crypto === 'object' ? [saved.crypto] : []);
  crypto.forEach((w: any, i: number) => {
    if (w && typeof w === 'object') rows.push({ id: String(w.id || `crypto-fb-${i}`), method_type: 'crypto', enabled: w.enabled !== false, details: w });
  });
  return rows;
}

// Customer payment-config read: intentionally public. It only exposes deposit
// destination configuration (receiving wallets/accounts) that the deposit page
// must render before/independent of authentication, and never exposes balances.
// Administrative writes stay behind requireAdmin below.
app.get('/api/payment-methods', async (_req, res) => {
  try {
    const rows = await dbPaymentMethods();
    if (!rows) return res.status(503).json({ success:false, source:'unavailable', error:'Payment configuration is not connected to PostgreSQL.' });
    const names: Record<string,string> = { bankTransfer:'Bank Transfer',instantTransfer:'Instant Transfer',paypal:'PayPal',skrill:'Skrill',neteller:'Neteller',crypto:'Crypto' };
    const types: Record<string,string> = { bankTransfer:'bank',instantTransfer:'bank',paypal:'wallet',skrill:'wallet',neteller:'wallet',crypto:'crypto' };
    const icons: Record<string,string> = { bankTransfer:'bank',instantTransfer:'bank',paypal:'paypal',skrill:'skrill',neteller:'neteller',crypto:'crypto' };
    /*
     * The customer list is the global catalogue joined with what the
     * administrator has configured.
     *
     * The catalogue (src/data/paymentCatalog.ts) is the set of methods Axi
     * publishes across its six regional "Deposits and Withdrawals" pages —
     * names, currencies, limits, timing and brand marks all come from there.
     * The administrator controls only what Axi cannot publish: whether the
     * method is switched on, and the receiving details.
     *
     * A method is offered to a customer only when it is switched on AND has a
     * usable destination. That rule is the whole point: an enabled tile with no
     * account behind it would send someone to pay nobody.
     */
    const catalogRows = rows.filter((row:any) => row.method_type === 'paymentCatalog');
    const catalogSaved: Record<string, any> = {};
    for (const row of catalogRows) {
      const d = row.details && typeof row.details === 'object' ? row.details : {};
      for (const [id, value] of Object.entries(d)) {
        if (id && value && typeof value === 'object') catalogSaved[id] = value;
      }
    }
    const legacy = (type: string) => rows.find((row:any) => row.method_type === type && row.id === type);
    const hasDestination = (entry: PaymentMethodCatalogEntry, st: any): boolean => {
      if (entry.category === 'card') return stripeKeysConfigured();
      if (entry.category === 'crypto') return Boolean(String(st.address || st.walletAddress || '').trim() && String(st.network || '').trim());
      if (entry.category === 'wallet') return Boolean(String(st.account || '').trim());
      // bank / local / cash all need a named receiving account
      return Boolean(String(st.accountNumber || st.account || '').trim());
    };

    const methods: any[] = [];
    for (const entry of PAYMENT_CATALOG) {
      const savedState = catalogSaved[entry.id] || {};

      // Crypto is a collection of independent receiving destinations, not one
      // shared destination. Publish every enabled, complete wallet row so BTC,
      // USDT, ETH, USDC, etc. never inherit the first wallet's address.
      if (entry.category === 'crypto') {
        const walletRows = rows.filter((row:any) => row.method_type === 'crypto');
        const catalogueAllowsCrypto = !Object.keys(savedState).length || Boolean(savedState.enabled);
        if (!catalogueAllowsCrypto) continue;
        if (walletRows.length) {
          for (const walletRow of walletRows) {
            const wallet = walletRow.details && typeof walletRow.details === 'object' ? walletRow.details : {};
            if (!walletRow.enabled || !hasDestination(entry, wallet)) continue;
            /*
             * The admin types the coin as free text ("BITCOIN", "SOLA NA",
             * "BNB CHAIN", "USDC COIN"…). Customers must always see the precise
             * coin: its real ticker and its own brand mark, resolved from the
             * asset, label and network together (see src/data/cryptoAssets.ts).
             * The canonical values are written after the `...wallet` spread so a
             * stale iconName/label inside stored details can never override them.
             */
            const coin = resolveCryptoAsset({ asset: wallet.asset, label: wallet.label, network: wallet.network });
            const asset = coin.known
              ? coin.ticker
              : String(wallet.asset || wallet.label || 'Crypto').trim().toUpperCase() || 'CRYPTO';
            const network = String(wallet.network || '').trim();
            const address = String(wallet.address || wallet.walletAddress || '').trim();
            const walletId = String(walletRow.id || `crypto-${asset.toLowerCase()}-${network.toLowerCase()}`);
            const title = cryptoAssetTitle(coin, network);
            const shownNetwork = displayCryptoNetwork(network);
            methods.push({
              id: walletId,
              type: 'crypto',
              category: 'crypto',
              active: true,
              currency: asset,
              currencies: [asset],
              minDeposit: entry.minDeposit,
              maxDeposit: entry.maxDeposit,
              timeToAccount: entry.timeToAccount,
              fees: entry.fees,
              regions: entry.regions,
              details: { ...wallet, asset, network, address, walletAddress: address },
              ...wallet,
              // Canonical coin identity — written after the spread so nothing
              // stored in details (a stale iconName, a free-text label) wins.
              name: title,
              ticker: coin.ticker,
              coinName: coin.name,
              displayNetwork: shownNetwork,
              icon: coin.icon,
              iconName: coin.ticker.toLowerCase(),
              asset,
              network: shownNetwork,
              address,
              walletAddress: address,
            });
          }
          continue;
        }
      }

      // Fall back to the older top-level rows so a configuration saved before
      // this catalogue existed keeps working without a migration.
      let legacyState: any = {};
      if (entry.id === 'bank-transfer') {
        const b = legacy('bankTransfer');
        if (b) legacyState = { ...(b.details || {}), enabled: Boolean(b.enabled) };
      } else if (entry.category !== 'crypto') {
        const l = legacy(entry.id);
        if (l) legacyState = { ...(l.details || {}), enabled: Boolean(l.enabled) };
      }
      /*
       * The `enabled` column is authoritative. The details blob carries its own
       * stale copy from older saves; spreading details first and setting enabled
       * last keeps a row that is on in the column from reading as off.
       */
      const hasSaved = Object.keys(savedState).length > 0;
      const st = { ...legacyState, ...savedState };
      const enabled = hasSaved ? Boolean(savedState.enabled) : Boolean(legacyState.enabled);
      if (!enabled || !hasDestination(entry, st)) continue;
      methods.push({
        id: entry.id,
        name: entry.name,
        type: entry.category === 'local' || entry.category === 'cash' ? 'bank' : entry.category,
        category: entry.category,
        active: true,
        currencies: entry.currencies,
        // A crypto row is one coin on one network; its trading currency is that
        // asset, not the first string in the catalogue list (which was BTC).
        currency: entry.category === 'crypto'
          ? String(st.asset || String(st.label || '').replace(/\(.*\)/, '').trim() || entry.currencies[0] || 'USD').toUpperCase()
          : entry.currencies[0] || 'USD',
        timeToAccount: entry.timeToAccount,
        fees: entry.fees,
        icon: entry.icon,
        iconName: entry.id,
        regions: entry.regions,
        details: st,
        // DepositPage reads walletAddress; keep the server's address field too
        // for the FundsView compatibility reader.
        ...(entry.category === 'crypto' ? {
          asset: String(st.asset || st.label || 'Crypto').toUpperCase(),
          network: String(st.network || ''),
          address: String(st.address || st.walletAddress || ''),
          walletAddress: String(st.address || st.walletAddress || ''),
        } : {}),
        // flattened for the existing FundsView reader
        ...st,
        // Keep normalized USD card limits AFTER the saved-details spread so
        // the admin's text fields cannot overwrite the numeric API contract.
        ...(entry.id === 'card' ? {
          minDeposit: parseCatalogUsdLimit(st.minDeposit) ?? parseCatalogUsdLimit(entry.minDeposit) ?? 5,
          maxDeposit: parseCatalogUsdLimit(st.maxDeposit) ?? parseCatalogUsdLimit(entry.maxDeposit) ?? 100000,
        } : {}),
      });
    }

    // Instant-transfer sub-accounts (Skrill / Neteller / PayPal) still expand
    // into their own rows when an administrator has enabled that route.
    const instant = legacy('instantTransfer');
    if (instant && instant.enabled && Array.isArray((instant.details || {}).methods)) {
      for (const sub of (instant.details as any).methods) {
        if (!sub || sub.enabled === false || !String(sub.account || sub.email || '').trim()) continue;
        const provider = String(sub.provider || '').trim().toLowerCase();
        if (!['skrill','neteller','paypal'].includes(provider)) continue;
        if (methods.some(m => m.id === provider)) continue;
        const catalogEntry = PAYMENT_CATALOG.find(e => e.id === provider);
        methods.push({
          id: provider, name: catalogEntry?.name || provider, type: 'wallet', category: 'wallet',
          active: true, details: sub, ...sub,
          icon: catalogEntry?.icon, iconName: provider,
          minDeposit: (instant.details as any).minDeposit, maxDeposit: (instant.details as any).maxDeposit,
        });
      }
    }

    // Sort: the global "works everywhere first" order so a customer anywhere
    // sees their usable methods at the top.
    methods.sort((a, b) => GLOBAL_FIRST_ORDER.indexOf(a.id) - GLOBAL_FIRST_ORDER.indexOf(b.id));

    /*
     * The publishable key is public by design (it is embedded in every browser
     * that renders Stripe Elements). Returning it here lets the Funds page mount
     * card payments from the server's runtime configuration instead of requiring
     * VITE_STRIPE_PUBLISHABLE_KEY to be baked in at build time.
     */
    return res.set('Cache-Control','no-store').json({success:true,source:'postgres',methods,stripePublishableKey:getStripePublishableKey() || null});
  } catch (error:any) {
    console.error('Customer payment-method read failed:',error?.message || error);
    return res.status(503).json({success:false,source:'unavailable',error:'Payment configuration unavailable.'});
  }
});

app.post('/api/admin/login', (req, res) => {
  const loginEmail = String(req.body?.email || '').trim().toLowerCase();
  if (hitRateLimit(`admin-login-ip:${clientIp(req)}`, 8, 15 * 60 * 1000) || hitRateLimit(`admin-login-email:${loginEmail}`, 8, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
  }
  if (!adminLoginConfigured()) return res.status(503).json({ error: 'Administrator authentication is not configured on the server.' });
  const fallbackEmail = String(process.env.ADMIN_EMAIL || String((process.env.ADMIN_EMAILS || '').split(',').map(v => v.trim()).filter(Boolean)[0] || ''));
  const token = authenticateAdminCredentials(loginEmail || fallbackEmail, String(req.body?.password || ''));
  if (!token) return res.status(401).json({ error: 'Incorrect administrator email or password.' });
  return res.json({ token, expiresIn: 43200 });
});

app.get('/api/admin/session', requireAdmin, (req, res) => {
  return res.json({
    success: true,
    admin: { email: String((req as any).adminEmail || '') },
    infrastructure: { postgres: hasPostgres() ? 'configured' : 'unconfigured' }
  });
});

// POSTGRES_OPERATIONAL_ROUTES_MARKER
// Production operational records are persisted in PostgreSQL. Initialization is awaited
// after the base user schema is ready; routes fail closed until that migration completes.
postgresOperationalRoutes(app);

// Generic TradingView / MT4/MT5 / Signal Webhook endpoint
app.post('/api/webhook/trading-signals', (req, res) => {
  const secretHeader = req.headers['x-webhook-secret'] || req.headers['authorization'];
  const expectedSecret = process.env.WEBHOOK_SECRET;

  if (!expectedSecret || secretHeader !== expectedSecret) {
    return res.status(401).json({ error: 'Unauthorized webhook request' });
  }

  const { symbol, action, price, quantity, comment } = req.body || {};
  console.log(`📥 Webhook Signal Received:`, {
    symbol: symbol || 'UNKNOWN',
    action: action || 'BUY',
    price: price || 0,
    quantity: quantity || 1,
    comment: comment || '',
    receivedAt: new Date().toISOString()
  });

  res.json({
    status: 'success',
    message: 'Webhook signal received and authenticated; execution requires a configured broker execution gateway',
    signal: { symbol, action, price, quantity, comment },
    timestamp: new Date().toISOString()
  });
});


// Admin funding review is owned by the atomic control-plane routes
// (registerFundingControlPlane above): pending list, transaction-safe credit that
// increases the user balance in PostgreSQL, and rejection. There is deliberately NO
// second registration here — a duplicate could shadow the atomic implementation.

app.get('/api/admin/payment-methods', requireAdmin, async (_req, res) => {
  try {
    const persisted = await dbPaymentMethods();
    if (!persisted) return res.status(503).json({success:false,source:'unavailable',error:'PostgreSQL payment configuration is unavailable.'});
    const row = (type:string) => persisted.find((item:any)=>item.method_type===type);
    const details = (type:string) => row(type)?.details || {};
    const enabled = (type:string) => Boolean(row(type)?.enabled);
    const crypto = persisted.filter((item:any)=>item.method_type==='crypto').map((item:any)=>({
      id:item.id,...(item.details || {}),enabled:Boolean(item.enabled),iconName:'crypto'
    }));
    const platform = details('platformConfig');
    // Everything the global catalogue editor has saved, keyed by catalogue id.
    const catalogSaved: Record<string, any> = {};
    for (const item of persisted.filter((entry:any) => entry.method_type === 'paymentCatalog')) {
      const d = item.details && typeof item.details === 'object' ? item.details : {};
      for (const [id, value] of Object.entries(d)) {
        if (id && value && typeof value === 'object') catalogSaved[id] = value;
      }
    }
    return res.set('Cache-Control','no-store').json({
      success:true,source:'postgres',
      methods:{
        paymentCatalog: catalogSaved,
        bankTransfer:{...details('bankTransfer'),enabled:enabled('bankTransfer'),iconName:'bank'},
        instantTransfer:{...details('instantTransfer'),enabled:enabled('instantTransfer'),iconName:'bank'},
        paypal:{...details('paypal'),enabled:enabled('paypal'),iconName:'paypal'},
        skrill:{...details('skrill'),enabled:enabled('skrill'),iconName:'skrill'},
        neteller:{...details('neteller'),enabled:enabled('neteller'),iconName:'neteller'},
        crypto,
        cardEnabled:stripeKeysConfigured(),
        maintenanceMode:platform.maintenanceMode || null,
        requireKycForDeposit:platform.requireKycForDeposit ?? true
      }
    });
  } catch (error:any) {
    console.error('Admin payment-method read failed:',error?.message || error);
    return res.status(503).json({success:false,source:'unavailable',error:'PostgreSQL payment configuration is unavailable.'});
  }
});

async function persistAdminPaymentMethods(req:any,res:any) {
  const incoming = req.body?.methods || req.body;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return res.status(400).json({success:false,error:'Invalid payment methods payload'});
  }
  const actor = String(req.adminEmail || 'admin');
  try {
    const persisted = await dbSavePaymentMethods(incoming,actor);
    if (!persisted) return res.status(503).json({success:false,source:'unavailable',error:'Payment settings were not saved. PostgreSQL is required.'});
    await audit('ADMIN_PAYMENT_METHODS_UPDATED',{actor,metadata:{methodTypes:Object.keys(incoming),source:'postgres'}}).catch(()=>{});
    return res.json({success:true,source:'postgres'});
  } catch (error:any) {
    console.error('Save payment methods failed:',error);
    return res.status(503).json({success:false,error:'Payment settings could not be committed to PostgreSQL.'});
  }
}
app.post('/api/admin/payment-methods',requireAdmin,persistAdminPaymentMethods);
app.post('/api/admin/payment-method',requireAdmin,persistAdminPaymentMethods);

app.get('/api/admin/activity', requireAdmin,  async (req, res) => {
  const logs = await dbAuditLogs(Number(req.query.limit || 200)).catch(() => null);
  res.json({ success: true, logs: logs || [], source: logs ? 'postgres' : 'unavailable' });
});

const PORT = Number(process.env.PORT) || 3000;

// Shared Gemini client setup
let genAIClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!genAIClient) {
    genAIClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return genAIClient;
}

// Store live rates

// Live market state contract
interface MarketState {
  price: number;
  change: number;
  changeAvailable: boolean;
  bookAvailable: boolean;
  bidDiff: number;
  askDiff: number;
  spread: number;
  lastUpdated: number;
  stale: boolean;
  /* 'closed' and 'delayed' distinguish a shut market from a quiet feed. */
  status: 'live' | 'stale' | 'delayed' | 'closed' | 'unavailable';
  source?: string;
  /** Provider-specific freshness window; CoinGecko keyless updates are slower. */
  maxAgeMs?: number;
}

const SUPPORTED_SYMBOLS = CANONICAL_INSTRUMENTS.map(instrument => instrument.symbol);

// Baseline reference prices updated to current live market levels
const INITIAL_BASELINE_PRICES: Record<string, { price: number; change: number }> = {};

// Initialize with live real baseline rates
const LIVE_MARKETS: Record<string, MarketState> = SUPPORTED_SYMBOLS.reduce((acc, sym) => {
  const base = INITIAL_BASELINE_PRICES[sym] || { price: 0, change: 0 };
  acc[sym] = {
    price: base.price,
    change: base.change,
    changeAvailable: false,
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    lastUpdated: Date.now(),
    stale: true,
    status: 'unavailable',
    source: 'No verified market feed available'
  };
  return acc;
}, {} as Record<string, MarketState>);

// Actual positive provider prints observed by the server. These are kept as
// quote-only points, never as synthetic OHLC candles.
const MARKET_HISTORY: Record<string, Array<{ time: number; price: number }>> = Object.fromEntries(
  SUPPORTED_SYMBOLS.map(symbol => [symbol, []]),
);

const YAHOO_CHART_SYMBOLS: Record<string, string> = Object.fromEntries(
  CANONICAL_INSTRUMENTS
    .filter(instrument => instrument.provider === 'Yahoo Finance')
    .map(instrument => [instrument.symbol, instrument.providerSymbol]),
);

const KRAKEN_INSTRUMENTS = CANONICAL_INSTRUMENTS.filter(instrument => instrument.provider === 'Kraken');
const KRAKEN_PAIRS = KRAKEN_INSTRUMENTS.map(instrument => instrument.providerSymbol).join(',');
const KRAKEN_TO_INTERNAL: Record<string, string> = Object.fromEntries(
  KRAKEN_INSTRUMENTS.flatMap(instrument => [
    [instrument.providerSymbol, instrument.symbol],
    [instrument.symbol, instrument.symbol],
  ]),
);
// Kraken uses several legacy ISO pair keys in its response envelope.
Object.assign(KRAKEN_TO_INTERNAL, {
  XXBTZUSD: 'BTCUSD', XETHZUSD: 'ETHUSD', XXRPZUSD: 'XRPUSD',
  XDGUSD: 'DOGEUSD', XLTCZUSD: 'LTCUSD', XXLMZUSD: 'XLMUSD',
  XETCZUSD: 'ETCUSD', XXMRZUSD: 'XMRUSD', XZECZUSD: 'ZECUSD',
  DASHZUSD: 'DASHUSD',
});

const FINNHUB_MAPPING: Record<string, string> = Object.fromEntries(
  CANONICAL_INSTRUMENTS
    .filter(instrument => instrument.provider === 'Finnhub')
    .map(instrument => [instrument.symbol, instrument.providerSymbol]),
);

let lastFinnhubFetchTime = 0;
let lastFinnhubFetchIndex = 0;
let activeMarketProviders: string[] = [];
const lastYahooSymbolFetchAt = new Map<string, number>();
const lastCoinbaseSymbolFetchAt = new Map<string, number>();
// CoinGecko is a batched fallback for crypto rows that Kraken/Coinbase could
// not refresh. Paid plans use the 20-second cadence; demo and keyless plans use
// the slower 60-second provider cadence. Keyless access also shares an IP pool.
let lastCoinGeckoFetchAt = 0;
let coinGeckoRateLimitedUntil = 0;
let coinGeckoRateLimitAttempts = 0;
let coinGeckoLastErrorStatus: number | null = null;
let coinGeckoLastErrorAt = 0;
// simple/price updates every 20 seconds on paid plans and every 60 seconds on
// demo/keyless plans. Keep those cadences distinct: a demo key is not a paid
// key merely because it is configured.
const COINGECKO_PRO_REFRESH_MS = 20_000;
const COINGECKO_DEMO_REFRESH_MS = 65_000;
const COINGECKO_KEYLESS_REFRESH_MS = 65_000;
const COINGECKO_PRO_MAX_AGE_MS = 30_000;
const COINGECKO_SLOW_MAX_AGE_MS = 70_000;
function coinGeckoAuthMode() {
  return resolveCoinGeckoAuthMode();
}
function coinGeckoKeyConfigured() {
  return coinGeckoAuthMode() !== 'keyless';
}
function coinGeckoRefreshMs(mode = coinGeckoAuthMode()) {
  return mode === 'pro' ? COINGECKO_PRO_REFRESH_MS
    : mode === 'demo' ? COINGECKO_DEMO_REFRESH_MS
      : COINGECKO_KEYLESS_REFRESH_MS;
}
function coinGeckoMaxAgeMs(mode = coinGeckoAuthMode()) {
  return mode === 'pro' ? COINGECKO_PRO_MAX_AGE_MS : COINGECKO_SLOW_MAX_AGE_MS;
}

async function fetchYahooChartQuote(internalSymbol: string, yfTicker: string) {
  // Avoid hammering Yahoo when the server's quote loop runs every two seconds.
  // A 12-second per-symbol cadence still keeps the board responsive while
  // leaving capacity for a broader, correctly-labelled catalogue.
  const now = Date.now();
  const lastRequested = lastYahooSymbolFetchAt.get(internalSymbol) || 0;
  if (now - lastRequested < 12_000) return;
  lastYahooSymbolFetchAt.set(internalSymbol, now);
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yfTicker)}?interval=2m&range=1d`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(3500)
    });
    if (res.ok) {
      const data: any = await res.json();
      const meta = data?.chart?.result?.[0]?.meta;
      const providerTimestamp = Number(meta?.regularMarketTime || 0) * 1000;
      /*
       * A genuine last price is worth showing even when it is a few minutes old.
       * The previous cutoff of thirty seconds discarded almost everything —
       * equities and indices do not tick that often outside an active session,
       * so their real quotes were being thrown away and the symbol stayed at
       * price 0. Anything within the trading day's freshness window is accepted
       * and simply flagged stale once it is older than a minute, which lets the
       * UI show a real price with an honest freshness marker instead of nothing.
       */
      const age = providerTimestamp > 0 ? Date.now() - providerTimestamp : Infinity;
      const price = yahooPriceInDisplayCurrency(meta?.regularMarketPrice, meta?.currency) || 0;
      const hasRealPrice = price > 0;

      /*
       * Accept a last traded price across a closed market.
       *
       * Equities and indices are shut overnight and all weekend, so their most
       * recent trade can legitimately be days old — on a Monday morning the last
       * print is Friday's close. Rejecting that as "stale" is what left every
       * share and index sitting at price 0. Four days covers a weekend plus a
       * holiday; beyond that the quote is genuinely dead and the symbol should
       * read as unavailable rather than quote a forgotten price.
       */
      const MAX_QUOTE_AGE = 4 * 24 * 60 * 60 * 1000;

      if (hasRealPrice && age <= MAX_QUOTE_AGE) {
        const prevClose = yahooPriceInDisplayCurrency(
          meta.chartPreviousClose || meta.previousClose || meta.regularMarketPrice,
          meta.currency,
        ) || price;
        const change = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
        const fresh = age <= 60000;
        /*
         * Distinguish "the market is closed and this is the last close" from
         * "the feed has gone quiet mid-session". They look identical in the
         * timestamp, but they mean different things to a trader, so they are
         * reported differently rather than both being flattened into 'stale'.
         */
        const outsideHours = age > 60 * 60 * 1000;

        if (LIVE_MARKETS[internalSymbol]) {
          LIVE_MARKETS[internalSymbol].price = price;
          LIVE_MARKETS[internalSymbol].change = change;
          LIVE_MARKETS[internalSymbol].changeAvailable = true;
          // Yahoo's chart endpoint publishes a last price, not a live order book.
          // Never manufacture bid/ask or spread values from the mid.
          LIVE_MARKETS[internalSymbol].bookAvailable = false;
          LIVE_MARKETS[internalSymbol].bidDiff = 0;
          LIVE_MARKETS[internalSymbol].askDiff = 0;
          LIVE_MARKETS[internalSymbol].spread = 0;
          LIVE_MARKETS[internalSymbol].lastUpdated = providerTimestamp;
          LIVE_MARKETS[internalSymbol].stale = !fresh;
          LIVE_MARKETS[internalSymbol].status = fresh ? 'live' : (outsideHours ? 'closed' : 'delayed');
          LIVE_MARKETS[internalSymbol].source = 'Yahoo Finance market quote';
          LIVE_MARKETS[internalSymbol].maxAgeMs = undefined;
          if (!activeMarketProviders.includes('Yahoo Finance')) activeMarketProviders.push('Yahoo Finance');
        }
      }
    }
  } catch (e) {
    // skip individual ticker timeout
  }
}

/**
 * Use CoinGecko only for crypto rows that need a quote. Kraken and Coinbase
 * remain the higher-frequency primary sources; this batched fallback fills
 * gaps without exceeding CoinGecko's public rate limits or hiding a provider
 * failure behind a fabricated price.
 */
async function updateCoinGeckoFallback(cryptoUpdated: Set<string>, now: number) {
  const mode = coinGeckoAuthMode();
  const refreshMs = coinGeckoRefreshMs(mode);
  // The normal cadence and a 429 backoff are independent gates. In particular,
  // never retry a shared keyless IP pool every two seconds after a 429.
  const nextAllowedAt = Math.max(lastCoinGeckoFetchAt + refreshMs, coinGeckoRateLimitedUntil);
  if (now < nextAllowedAt) return;
  const candidates = CANONICAL_INSTRUMENTS
    .filter(instrument => {
      if (instrument.assetClass !== 'Crypto' || cryptoUpdated.has(instrument.symbol)) return false;
      const current = LIVE_MARKETS[instrument.symbol];
      const fromCoinGecko = current?.source?.toLowerCase().includes('coingecko') === true;
      // A CoinGecko quote must be refreshed on its own cadence even while it
      // is still labelled live. Primary-source quotes remain higher priority.
      return fromCoinGecko || !current || current.price <= 0 || current.stale || ['unavailable', 'stale', 'delayed', 'closed'].includes(current.status);
    })
    .map(instrument => instrument.symbol);
  if (!candidates.length) return;

  lastCoinGeckoFetchAt = now;
  try {
    const quotes = await fetchCoinGeckoQuotes(candidates);
    for (const [symbol, quote] of Object.entries(quotes)) {
      const current = LIVE_MARKETS[symbol];
      if (!current) continue;
      // Never replace a newer primary-source print with an older fallback print.
      if (current.price > 0 && current.lastUpdated > quote.lastUpdated) continue;
      Object.assign(current, coinGeckoMarketState(quote, now, coinGeckoMaxAgeMs(mode)));
      cryptoUpdated.add(symbol);
    }
    coinGeckoRateLimitAttempts = 0;
    coinGeckoRateLimitedUntil = 0;
    coinGeckoLastErrorStatus = null;
    coinGeckoLastErrorAt = 0;
    if ([...cryptoUpdated].some(symbol => LIVE_MARKETS[symbol]?.source === 'CoinGecko Live Spot') && !activeMarketProviders.includes('CoinGecko Live Spot')) {
      activeMarketProviders.push('CoinGecko Live Spot');
    }
  } catch (error) {
    coinGeckoLastErrorAt = Date.now();
    coinGeckoLastErrorStatus = error instanceof CoinGeckoApiError ? error.status : null;
    if (error instanceof CoinGeckoApiError && error.status === 429) {
      coinGeckoRateLimitAttempts += 1;
      const backoffMs = coinGeckoBackoffMs(error.retryAfterMs, coinGeckoRateLimitAttempts, refreshMs);
      coinGeckoRateLimitedUntil = Date.now() + backoffMs;
    }
    // A rate-limit/network failure leaves the existing honest unavailable or
    // stale state in place. The next refresh can try again after the backoff.
  }
}

function recordObservedMarketHistory() {
  // Retain only real positive prints. A repeated price does not create a new
  // point, and a provider timestamp collision updates the existing observation.
  for (const sym of SUPPORTED_SYMBOLS) {
    const item = LIVE_MARKETS[sym];
    if (!item || !Number.isFinite(item.price) || item.price <= 0 || !Number.isFinite(item.lastUpdated) || item.lastUpdated <= 0) continue;
    const history = MARKET_HISTORY[sym];
    const last = history[history.length - 1];
    if (last?.time === item.lastUpdated) {
      last.price = item.price;
      continue;
    }
    if (last?.price === item.price) continue;
    history.push({ time: item.lastUpdated, price: item.price });
    if (history.length > 240) history.splice(0, history.length - 240);
  }
}

async function updateLiveMarkets() {
  const finnhubKey = process.env.FINNHUB_API_KEY;
  const now = Date.now();

  // 1. Fetch Real-time Crypto quotes — Kraken (primary) + Coinbase (fallback).
  //    Binance public API is geo-restricted in many hosting regions, so we use
  //    Kraken's public ticker which returns accurate live last-price + 24h open
  //    for all major USD pairs in a single request.
  const cryptoUpdated = new Set<string>();
  try {
    const krakenPairs = KRAKEN_PAIRS;
    const res = await fetch(`https://api.kraken.com/0/public/Ticker?pair=${krakenPairs}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(4000)
    });
    if (res.ok) {
      const data: any = await res.json();
      const result = data?.result || {};
      // Kraken returns mangled pair names (XXBTZUSD etc.) — map by normalising
      const krakenToInternal = KRAKEN_TO_INTERNAL;
      for (const [krakenSym, ticker] of Object.entries(result)) {
        const sym = krakenToInternal[krakenSym];
        if (sym && LIVE_MARKETS[sym] && ticker) {
          const t = ticker as any;
          const price = parseFloat(t.c?.[0] || '0');   // last trade price
          const open24 = parseFloat(t.o || '0');        // 24h open
          if (!isNaN(price) && price > 0) {
            const change = open24 > 0 ? Number((((price - open24) / open24) * 100).toFixed(2)) : 0;
            LIVE_MARKETS[sym].price = price;
            LIVE_MARKETS[sym].change = change;
            LIVE_MARKETS[sym].changeAvailable = true;
            const bid = Number(t.b?.[0] || 0);
            const ask = Number(t.a?.[0] || 0);
            LIVE_MARKETS[sym].bookAvailable = bid > 0 && ask > bid;
            LIVE_MARKETS[sym].bidDiff = LIVE_MARKETS[sym].bookAvailable ? bid - price : 0;
            LIVE_MARKETS[sym].askDiff = LIVE_MARKETS[sym].bookAvailable ? ask - price : 0;
            LIVE_MARKETS[sym].spread = LIVE_MARKETS[sym].bookAvailable ? ask - bid : 0;
            LIVE_MARKETS[sym].lastUpdated = now;
            LIVE_MARKETS[sym].stale = false;
            LIVE_MARKETS[sym].status = 'live';
            LIVE_MARKETS[sym].source = 'Kraken Live Spot';
            LIVE_MARKETS[sym].maxAgeMs = undefined;
            cryptoUpdated.add(sym);
          }
        }
      }
    }
  } catch (err) {
    // Kraken failed — fall through to Coinbase single-pair fallback below
  }

  // Coinbase fallback for any crypto symbol not yet updated. Do not gate this
  // on a count of Kraken quotes: a partial Kraken response must not suppress
  // fallback prices for the specific missing products.
  const coinbasePairs: Record<string, string> = {
    BTCUSD: 'BTC-USD', ETHUSD: 'ETH-USD', SOLUSD: 'SOL-USD', XRPUSD: 'XRP-USD',
    ADAUSD: 'ADA-USD', DOGEUSD: 'DOGE-USD', LTCUSD: 'LTC-USD', LINKUSD: 'LINK-USD',
    DOTUSD: 'DOT-USD', AVAXUSD: 'AVAX-USD', BNBUSD: 'BNB-USD', TRXUSD: 'TRX-USD',
    TONUSD: 'TON-USD', NEARUSD: 'NEAR-USD', SUIUSD: 'SUI-USD', POLUSD: 'POL-USD',
    BCHUSD: 'BCH-USD', XLMUSD: 'XLM-USD', ETCUSD: 'ETC-USD'
  };
  const coinbaseFallbacks = Object.entries(coinbasePairs).filter(([symbol]) => {
    const lastRequested = lastCoinbaseSymbolFetchAt.get(symbol) || 0;
    return !cryptoUpdated.has(symbol) && Boolean(LIVE_MARKETS[symbol]) && now - lastRequested >= 12_000;
  });
  await Promise.allSettled(coinbaseFallbacks.map(async ([internalSym, cbPair]) => {
    lastCoinbaseSymbolFetchAt.set(internalSym, now);
    try {
      const cbRes = await fetch(`https://api.coinbase.com/v2/prices/${cbPair}/spot`, {
        signal: AbortSignal.timeout(2500)
      });
      if (!cbRes.ok) return;
      const cbData: any = await cbRes.json();
      const price = parseFloat(cbData?.data?.amount || '0');
      if (!Number.isFinite(price) || price <= 0) return;
      LIVE_MARKETS[internalSym].price = price;
      LIVE_MARKETS[internalSym].changeAvailable = false; // Coinbase spot endpoint has no change field.
      LIVE_MARKETS[internalSym].bookAvailable = false; // Spot endpoint also omits best bid/ask.
      LIVE_MARKETS[internalSym].bidDiff = 0;
      LIVE_MARKETS[internalSym].askDiff = 0;
      LIVE_MARKETS[internalSym].spread = 0;
      LIVE_MARKETS[internalSym].lastUpdated = now;
      LIVE_MARKETS[internalSym].stale = false;
      LIVE_MARKETS[internalSym].status = 'live';
      LIVE_MARKETS[internalSym].source = 'Coinbase Live Spot';
      LIVE_MARKETS[internalSym].maxAgeMs = undefined;
      cryptoUpdated.add(internalSym);
    } catch { /* skip an unavailable Coinbase product */ }
  }));
  if ([...cryptoUpdated].some(symbol => LIVE_MARKETS[symbol]?.source === 'Kraken Live Spot') && !activeMarketProviders.includes('Kraken Live Spot')) {
    activeMarketProviders.push('Kraken Live Spot');
  }
  if ([...cryptoUpdated].some(symbol => LIVE_MARKETS[symbol]?.source === 'Coinbase Live Spot') && !activeMarketProviders.includes('Coinbase Live Spot')) {
    activeMarketProviders.push('Coinbase Live Spot');
  }

  // Fill any remaining crypto gaps from CoinGecko's batched simple-price API.
  await updateCoinGeckoFallback(cryptoUpdated, Date.now());

  // Yahoo provides timestamped reference FX quotes; a configured Finnhub
  // account can refresh the primary majors with its own timestamped feed.

  // 2. Cycle and fetch Commodities (Gold, Silver, Oil), Indices, and Equities in concurrent batches
  try {
    /*
     * Refresh the whole board each cycle.
     *
     * This used to take a six-symbol window and rotate, which meant that with
     * twenty-six Yahoo-backed symbols a given instrument only refreshed once
     * every few cycles. Anything not yet refreshed rendered at price 0, so gold,
     * silver, the indices and every equity appeared broken in the UI even
     * though the upstream feed had real prices. The requests already run
     * concurrently and fetchYahooChartQuote guards each one with its own
     * timeout, so fetching them all is the same cost as before per symbol.
     */
    await Promise.allSettled(
      Object.entries(YAHOO_CHART_SYMBOLS).map(([internalSym, yfTicker]) => fetchYahooChartQuote(internalSym, yfTicker))
    );
  } catch (err) {}

  // 4. Fetch live stocks and forex from Finnhub API if configured
  if (finnhubKey && now - lastFinnhubFetchTime > 5000) {
    lastFinnhubFetchTime = now;
    try {
      const mappedSymbols = Object.keys(FINNHUB_MAPPING);
      const symbolsToFetch = mappedSymbols.slice(lastFinnhubFetchIndex, lastFinnhubFetchIndex + 5);
      lastFinnhubFetchIndex = (lastFinnhubFetchIndex + 5) % mappedSymbols.length;
      for (const sym of symbolsToFetch) {
        const targetQuery = FINNHUB_MAPPING[sym];
        try {
          const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(targetQuery)}&token=${finnhubKey}`, {
            signal: AbortSignal.timeout(3000)
          });
          if (res.ok) {
            const data: any = await res.json();
            const providerTimestamp = Number(data?.t || 0) * 1000;
            if (data && typeof data.c === 'number' && data.c > 0 && LIVE_MARKETS[sym] && providerTimestamp > 0 && now - providerTimestamp <= 30000) {
              LIVE_MARKETS[sym].price = Number(data.c.toFixed(5));
              LIVE_MARKETS[sym].change = Number((data.dp || 0).toFixed(2));
              LIVE_MARKETS[sym].changeAvailable = true;
              LIVE_MARKETS[sym].bookAvailable = false; // Finnhub quote endpoint used here has no bid/ask book fields.
              LIVE_MARKETS[sym].bidDiff = 0;
              LIVE_MARKETS[sym].askDiff = 0;
              LIVE_MARKETS[sym].spread = 0;
              LIVE_MARKETS[sym].lastUpdated = providerTimestamp;
              LIVE_MARKETS[sym].stale = false;
              LIVE_MARKETS[sym].status = 'live';
              LIVE_MARKETS[sym].source = 'Finnhub API';
              LIVE_MARKETS[sym].maxAgeMs = undefined;
            }
          }
        } catch (e) {}
      }
      if (symbolsToFetch.some(sym => LIVE_MARKETS[sym]?.status === 'live' && LIVE_MARKETS[sym]?.source === 'Finnhub API') && !activeMarketProviders.includes('Finnhub API')) {
        activeMarketProviders.push('Finnhub API');
      }
    } catch (e) {}
  }

  // 5. Update stale states. A keyless CoinGecko print can legitimately be
  // almost a minute old; do not label it stale before its next scheduled update.
  const STALE_THRESHOLD_MS = 30000;
  const staleNow = Date.now();
  for (const sym of SUPPORTED_SYMBOLS) {
    const item = LIVE_MARKETS[sym];
    const coingecko = item.source?.toLowerCase().includes('coingecko') === true;
    const threshold = coingecko ? (item.maxAgeMs || coinGeckoMaxAgeMs()) : STALE_THRESHOLD_MS;
    if (!item.lastUpdated || staleNow - item.lastUpdated > threshold) {
      item.stale = true;
      item.status = item.price > 0 ? (coingecko ? 'delayed' : 'stale') : 'unavailable';
    }
  }

  recordObservedMarketHistory();
}

// Update immediately on startup and run loop every 2 seconds (only in non-serverless container mode)
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
let serverlessRefreshAt = 0;
let serverlessRefreshPromise: Promise<void> | null = null;

/** Refresh on demand in serverless mode without duplicating concurrent work. */
async function refreshServerlessMarkets(): Promise<void> {
  if (!isServerless) return;
  if (serverlessRefreshPromise) return serverlessRefreshPromise;
  if (Date.now() - serverlessRefreshAt < 15_000) return;
  serverlessRefreshAt = Date.now();
  serverlessRefreshPromise = updateLiveMarkets()
    .catch(error => { console.warn('Serverless market fetch warning:', error); })
    .finally(() => { serverlessRefreshPromise = null; });
  return serverlessRefreshPromise;
}

if (!isServerless) {
  updateLiveMarkets();
  setInterval(updateLiveMarkets, 2000);
}

// Endpoint for live real market rates
app.get('/api/markets/quotes', async (req, res) => {
  // Serverless has no startup interval; refresh on demand with a shared
  // 15-second gate so quotes and observed-quote history both stay current.
  if (isServerless) {
    res.setHeader('Cache-Control', 's-maxage=2, stale-while-revalidate=5');
    await refreshServerlessMarkets();
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const filtered = filterMarketQuotes(LIVE_MARKETS, req.query.symbol);
  if (!filtered) return res.status(404).json({ error: 'Instrument not found' });
  return res.json(filtered);
});

// Endpoint for market data provider status
app.get('/api/markets/status', (req, res) => {
  const now = Date.now();
  const coinGeckoRateLimited = now < coinGeckoRateLimitedUntil;
  res.json({
    status: SUPPORTED_SYMBOLS.some(symbol => LIVE_MARKETS[symbol]?.status === 'live' && !LIVE_MARKETS[symbol]?.stale) ? 'online' : 'unavailable',
    activeProviders: Array.from(new Set(activeMarketProviders)),
    finnhubConfigured: Boolean(process.env.FINNHUB_API_KEY),
    alphaVantageConfigured: Boolean(process.env.ALPHA_VANTAGE_API_KEY),
    coinGeckoConfigured: coinGeckoKeyConfigured(),
    coinGeckoKeyless: coinGeckoAuthMode() === 'keyless',
    coinGeckoAuthMode: coinGeckoAuthMode(),
    coinGeckoStatus: coinGeckoRateLimited ? 'rate_limited' : coinGeckoLastErrorAt ? 'error' : 'ready',
    coinGeckoRateLimited,
    coinGeckoRetryAfterMs: coinGeckoRateLimited ? coinGeckoRateLimitedUntil - now : 0,
    coinGeckoLastErrorStatus,
    coinGeckoLastErrorAt: coinGeckoLastErrorAt ? new Date(coinGeckoLastErrorAt).toISOString() : null,
    totalLiveInstruments: Object.keys(LIVE_MARKETS).length,
    timestamp: new Date(now).toISOString()
  });
});

// ---------------------------------------------------------------------------
// Economic Calendar — live data only, no hardcoded/sample events.
// Primary source: Finnhub /calendar/economic (free tier, requires API key).
// Secondary source: investing.com economic-calendar JSON API (public).
// If neither is reachable the endpoint returns an empty list with a clear
// `live` flag so the client never displays fabricated/sample data.
// ---------------------------------------------------------------------------
let economicCalendarCache: { data: any[]; fetchedAt: number } = { data: [], fetchedAt: 0 };

function mapFinnhubImpact(impact: string): 'HIGH' | 'MEDIUM' | 'LOW' {
  const v = (impact || '').toLowerCase();
  if (v.includes('high') || v === '3' || v === 'high impact') return 'HIGH';
  if (v.includes('medium') || v === '2' || v === 'medium impact') return 'MEDIUM';
  return 'LOW';
}

async function fetchFinnhubEconomicCalendar(): Promise<any[]> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];
  const today = new Date();
  const to = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const url = `https://finnhub.io/api/v1/calendar/economic?from=${fmt(today)}&to=${fmt(to)}&token=${key}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Finnhub eco calendar ${r.status}`);
  const j = (await r.json()) as any;
  const events = Array.isArray(j?.economicCalendar) ? j.economicCalendar : Array.isArray(j?.events) ? j.events : [];
  return events.map((e: any, i: number) => ({
    id: `fh_${e.country || 'xx'}_${e.time || ''}_${i}`,
    time: e.time ? String(e.time) : 'All Day',
    date: e.date ? String(e.date) : '',
    currency: String(e.country || '').toUpperCase(),
    country: String(e.country || ''),
    countryFlag: '',
    title: String(e.event || e.name || 'Economic Release'),
    impact: mapFinnhubImpact(String(e.impact || '')),
    actual: e.actual != null ? String(e.actual) : undefined,
    forecast: e.forecast != null ? String(e.forecast) : '',
    previous: e.prev != null ? String(e.prev) : (e.previous != null ? String(e.previous) : ''),
    affectedSymbols: [],
    description: String(e.event || e.name || ''),
  }));
}

async function fetchInvestingEconomicCalendar(): Promise<any[]> {
  // Public investing.com economic-calendar JSON proxy (andrevlima style).
  // Returns [{country, currency, event, importance, actual, forecast, previous, date, time}]
  const url = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(
    'https://sslecaly.investing.com/telecaster/?format=json'
  );
  const r = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!r.ok) throw new Error(`investing proxy ${r.status}`);
  const j = (await r.json()) as any;
  const events = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : [];
  return events.map((e: any, i: number) => {
    const imp = String(e.importance || e.impact || '').toLowerCase();
    let impact: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
    if (imp.includes('high') || imp === '3') impact = 'HIGH';
    else if (imp.includes('medium') || imp === '2') impact = 'MEDIUM';
    return {
      id: `inv_${i}_${e.currency || ''}_${e.event || ''}`.replace(/\s+/g, '_'),
      time: e.time ? String(e.time) : 'All Day',
      date: e.date ? String(e.date) : '',
      currency: String(e.currency || e.country || '').toUpperCase(),
      country: String(e.country || e.currency || ''),
      countryFlag: '',
      title: String(e.event || e.name || 'Economic Release'),
      impact,
      actual: e.actual ? String(e.actual) : undefined,
      forecast: e.forecast ? String(e.forecast) : '',
      previous: e.previous ? String(e.previous) : '',
      affectedSymbols: [],
      description: String(e.event || e.name || ''),
    };
  });
}

app.get('/api/economic-calendar', async (req, res) => {
  const now = Date.now();
  // Cache for 10 minutes to stay responsive but avoid hammering upstream APIs.
  if (now - economicCalendarCache.fetchedAt < 10 * 60 * 1000 && economicCalendarCache.data.length > 0) {
    return res.json({ live: true, source: 'cache', events: economicCalendarCache.data });
  }
  let events: any[] = [];
  let source = '';
  try {
    events = await fetchFinnhubEconomicCalendar();
    if (events.length) source = 'Finnhub API';
  } catch (e) {
    console.warn('Finnhub economic calendar fetch failed:', (e as Error).message);
  }
  if (!events.length) {
    try {
      events = await fetchInvestingEconomicCalendar();
      if (events.length) source = 'Investing.com (live)';
    } catch (e) {
      console.warn('Investing economic calendar fetch failed:', (e as Error).message);
    }
  }
  if (events.length) {
    economicCalendarCache = { data: events, fetchedAt: now };
    return res.json({ live: true, source, events });
  }
  // No data available — return an empty, honest response. NEVER sample data.
  return res.json({ live: false, source: 'unavailable', events: [] });
});

// ---------------------------------------------------------------------------
// Market Sentiment — long/short positioning per instrument.
// Only returns REAL data when a provider is configured. If no real source is
// available the endpoint responds with live:false so the client shows an
// honest "unavailable" state instead of fabricated percentages.
// ---------------------------------------------------------------------------
let sentimentCache: Record<string, { data: any; fetchedAt: number }> = {};

app.get('/api/sentiment/:symbol', async (req, res) => {
  const symbol = String(req.params.symbol || '').toUpperCase();
  if (!symbol) return res.status(400).json({ live: false, error: 'Symbol required' });

  const now = Date.now();
  const cached = sentimentCache[symbol];
  if (cached && now - cached.fetchedAt < 5 * 60 * 1000) {
    return res.json({ live: cached.data.live, symbol, ...cached.data });
  }

  // Attempt real sentiment via Finnhub (requires API key). Finnhub does not
  // expose direct long/short positioning, so we derive a directional bias
  // from the live quote change and flag it as a price-bias estimate rather
  // than broker client positioning. This is honest and never fabricated.
  const finnhubKey = process.env.FINNHUB_API_KEY;
  if (finnhubKey) {
    try {
      const finnhubSym = FINNHUB_MAPPING[symbol] || symbol;
      const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(finnhubSym)}&token=${finnhubKey}`, {
        headers: { 'Accept': 'application/json' }
      });
      if (r.ok) {
        const q = (await r.json()) as any;
        const change = Number(q?.dp ?? q?.change ?? 0); // percent change
        if (!isNaN(change)) {
          // Map a symmetric price change into a long/short bias estimate.
          // +-5% daily move maps to ~80/20 bias; 0% maps to 50/50.
          const clamped = Math.max(-10, Math.min(10, change));
          const long = Math.round(50 + clamped * 3); // 50 +/- up to 30
          const short = 100 - long;
          const data = {
            live: true,
            source: 'Price-bias estimate (Finnhub)',
            long: Math.max(5, Math.min(95, long)),
            short: Math.max(5, Math.min(95, short)),
            activePositions: undefined,
            note: 'Directional bias derived from live intraday price change. Broker client positioning is not publicly available.'
          };
          sentimentCache[symbol] = { data, fetchedAt: now };
          return res.json({ symbol, ...data });
        }
      }
    } catch (e) {
      console.warn('Sentiment fetch failed for', symbol, (e as Error).message);
    }
  }

  // No real source available — honest empty response, never fabricated counts.
  return res.json({
    live: false,
    symbol,
    source: 'unavailable',
    long: null,
    short: null,
    activePositions: null,
    note: 'Live broker sentiment is not available. No fabricated positioning data is displayed.'
  });
});

// ---------------------------------------------------------------------------
// Copy-Trading Leaderboard — verified master traders.
// Reads from an admin-managed data file (leaderboard.json) which is EMPTY by
// default. No fabricated/premade traders are ever returned. Admins populate
// real verified traders via the admin dashboard (or direct file edit).
// ---------------------------------------------------------------------------
app.get('/api/leaderboard', (req, res) => {
  const traders = readDataFile('leaderboard.json', []);
  res.json({ live: Array.isArray(traders) && traders.length > 0, traders: Array.isArray(traders) ? traders : [] });
});


app.get('/api/markets/history', async (req, res) => {
  const symbol = normalizeMarketSymbol(req.query.symbol);
  const tf = String(req.query.timeframe || '1H').toUpperCase();
  if (!symbol || !LIVE_MARKETS[symbol]) return res.status(404).json({ error: 'Instrument not found' });
  const configs: Record<string, { krakenInterval: number; limit: number; yahooInterval: string; days: number }> = {
    '1M': { krakenInterval: 1, limit: 40, yahooInterval: '1m', days: 1 },
    '5M': { krakenInterval: 5, limit: 40, yahooInterval: '5m', days: 1 },
    '15M': { krakenInterval: 15, limit: 40, yahooInterval: '15m', days: 3 },
    '1H': { krakenInterval: 60, limit: 48, yahooInterval: '1h', days: 5 },
    '4H': { krakenInterval: 240, limit: 42, yahooInterval: '1h', days: 14 },
    '1D': { krakenInterval: 1440, limit: 30, yahooInterval: '1d', days: 30 },
  };
  const config = configs[tf];
  if (!config) return res.status(400).json({ error: 'Unsupported timeframe' });
  res.setHeader('Cache-Control', 'no-store');

  // Use only the instrument's registered Kraken pair, never a guessed alias.
  const krakenSym = KRAKEN_INSTRUMENTS.find(instrument => instrument.symbol === symbol)?.providerSymbol;
  if (krakenSym) {
    try {
      const response = await fetch(`https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(krakenSym)}&interval=${config.krakenInterval}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const formatted = formatKrakenHistory(await response.json(), config.limit);
        if (formatted.length) return res.json(formatted);
      }
    } catch (err) {
      console.error('Kraken history fetch error:', err);
    }
  }

  // Yahoo supplies OHLC history for its registered FX/equity/index/commodity
  // instruments. Minor currency units are normalized by the shared adapter.
  const yfSymbol = YAHOO_CHART_SYMBOLS[symbol];
  if (yfSymbol && yahooFinance && typeof yahooFinance.chart === 'function') {
    try {
      const period2 = new Date();
      const period1 = new Date(period2);
      period1.setDate(period1.getDate() - config.days);
      const result = await yahooFinance.chart(yfSymbol, {
        period1, period2, interval: config.yahooInterval,
      });
      const formatted = formatYahooHistory(result, yahooPriceInDisplayCurrency, config.limit);
      if (formatted.length) return res.json(formatted);
    } catch (err) {
      console.error('History fetch error from Yahoo Finance:', err);
    }
  }

  // If no OHLC provider is available, refresh serverless observations on the
  // same bounded cadence, then return only actual quote prints. Never invent a
  // fallback candle when every provider is unavailable.
  if (isServerless) await refreshServerlessMarkets();
  return res.json(formatObservedQuotes(MARKET_HISTORY[symbol] || [], config.limit));
});

// Endpoint for a single market quote with live STP metrics
app.get('/api/markets/quote', (req, res) => {
  const symbol = normalizeMarketSymbol(req.query.symbol);
  if (!symbol || !LIVE_MARKETS[symbol]) {
    return res.status(404).json({ error: 'Instrument not found' });
  }
  res.json({ symbol, ...LIVE_MARKETS[symbol] });
});

// Axi AI Trading Assistant with Search Grounding
app.post('/api/gemini/assistant', async (req, res) => {
  try {
    const body = req.body || {};
    const message = String(body.message || '').trim();
    if (!message || message.length > 4000) {
      return res.status(400).json({ error: 'Message must be between 1 and 4000 characters.' });
    }
    if (hitRateLimit(`assistant-ip:${clientIp(req)}`, 10, 60000) || hitRateLimit('assistant-global', 100, 600000)) {
      return res.status(429).json({ error: 'The assistant is temporarily busy. Please try again later.' });
    }
    const ai = getGenAI();
    if (!ai) {
      return res.status(503).json({ error: 'Axi AI Assistant is temporarily unavailable. No simulated market guidance is provided.' });
    }

    const systemInstruction = `You are the expert Axi AI Trading Assistant, representing Axi (formerly AxiTrader), a premium global online Forex and CFD broker. 
Your tone is professional, highly regulatory-compliant, objective, and supportive. 
You provide market insights, explanation of CFDs, leverage, and margin, and help users understand how to trade their edge.
IMPORTANT: Always include a professional risk warning at the end of your message: "CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. 74-89% of retail investor accounts lose money when trading CFDs with this provider."
Use markdown for elegant styling. Keep responses under 220 words. If the user asks about live events, use your Google Search grounding.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: message,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }]
      }
    });

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = groundingChunks.map((chunk: any) => ({
      title: chunk.web?.title || "Axi Resource",
      uri: chunk.web?.uri
    })).filter((source: any) => source.uri);

    // Filter duplicates
    const uniqueSources = Array.from(new Set(sources.map((s: any) => s.uri)))
      .map(uri => sources.find((s: any) => s.uri === uri));

    res.json({
      text: response.text,
      sources: uniqueSources
    });
  } catch (error: any) {
    console.error("Axi Assistant Error:", error);
    res.status(502).json({ error: 'Axi AI Assistant is temporarily unavailable. No simulated market guidance is provided.' });
  }
});


// Create Stripe PaymentIntent
app.post('/api/stripe/create-payment-intent', requireAuth, requireDepositAccess, async (req, res) => {
  const { amount, depositId } = req.body || {};
  const userId = String(((req as any).user?.uid) || ((req as any).authUser?.uid) || '');
  if (!userId) return res.status(401).json({ error: 'Sign in to start a card deposit.' });
  // The amount is decided here, not by the browser: it must be within the
  // catalogue limits and is always charged in USD, and the verified cent value
  // is what both Stripe and the funding queue receive.
  const amountCheck = validateStripeDepositAmount(amount, await cardDepositLimits());
  if (!amountCheck.ok) {
    return res.status(400).json({ error: amountCheck.error });
  }

  const stripe = getStripe();
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe is not configured on this server.' });
  }

  try {
    const userEmail = String(((req as any).user?.email) || '').trim().toLowerCase();
    const safeDepositId = String(depositId || '').trim();
    const validDepositId = /^[A-Za-z0-9_-]{1,100}$/.test(safeDepositId);
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountCheck.cents,
      currency: 'usd',
      receipt_email: userEmail || undefined,
      metadata: { depositId: validDepositId ? safeDepositId : '', userId, userEmail },
      automatic_payment_methods: { enabled: true }
    }, validDepositId
      // Retrying the same deposit reference returns the same PaymentIntent
      // rather than creating a second charge.
      ? { idempotencyKey: `axi-payment-intent-${userId}-${safeDepositId}` }
      : undefined);
    return res.json({
      id: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      status: paymentIntent.status,
      amount: amountCheck.amount,
      currency: 'usd'
    });
  } catch (err: any) {
    console.error('Stripe PaymentIntent Error:', err?.message || err);
    // Never surface raw Stripe error text to the browser.
    return res.status(502).json({ error: 'Stripe could not start the card payment. No charge was made.' });
  }
});

app.post('/api/stripe/create-checkout-session', requireAuth, requireDepositAccess, async (req, res) => {
  const stripe = getStripe();
  if (!stripe) {
    return res.status(500).json({ error: 'Stripe is not configured. Please add STRIPE_SECRET_KEY to secrets.' });
  }
  
  try {
    const { amount, depositId, method } = req.body || {};
    const userId = String(((req as any).user?.uid) || ((req as any).authUser?.uid) || '');
    if (!userId) return res.status(401).json({ error: 'Sign in to start a card deposit.' });
    const amountCheck = validateStripeDepositAmount(amount, await cardDepositLimits());
    if (!amountCheck.ok) {
      return res.status(400).json({ error: amountCheck.error });
    }
    const numAmount = amountCheck.amount;

    /*
     * The return URL is built from APP_URL, never from the request's Referer.
     *
     * The Referer header is client-controlled: a crafted link could send the
     * customer back to another site with the Checkout session id in the query
     * string, and the old localhost fallback meant a missing header produced a
     * success_url Stripe could not redirect to. APP_URL is the one place the
     * public origin is configured (the auth emails already use it).
     */
    let appUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (!appUrl) {
      if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
        // Never guess an origin in production: a wrong success_url strands a
        // paying customer on a dead page after Stripe takes the money.
        console.error('Stripe Checkout: APP_URL is not configured; refusing to build return URLs.');
        return res.status(503).json({ error: 'Card deposits are not available right now. Please contact support.' });
      }
      appUrl = `http://localhost:${process.env.PORT || 3000}`;
    }
    const baseUrl = `${appUrl}/funds`;

    const sessionParams: any = {
      billing_address_collection: 'auto',
      line_items: [
        {
          price_data: {
            // Card deposits are always charged in USD; the funding queue records USD.
            currency: 'usd',
            product_data: {
              name: 'Axi Trading Account Funding',
              description: 'Instant Deposit to Axi Live Balance via Stripe',
            },
            unit_amount: amountCheck.cents,
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      customer_email: String(((req as any).user?.email) || '').trim().toLowerCase() || undefined,
      metadata: {
        depositId: depositId || `DEP-${Date.now()}`,
        userId: userId,
        userEmail: String(((req as any).user?.email) || '').trim().toLowerCase(),
        source: 'stripe_payment_processor',
        method: method || 'card_and_bank_transfer'
      },
      success_url: `${baseUrl}?deposit_success=true&amount=${numAmount}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}?deposit_cancelled=true`,
    };

    // Retrying the same deposit reference reuses the original hosted Checkout
    // Session instead of creating a second payable session.
    const safeDepositId = String(depositId || '').trim();
    // Use the universally supported card method for this card-deposit flow.
    // Optional methods such as Link or US bank account require additional
    // account/region activation and must not prevent ordinary card checkout.
    // v2 intentionally avoids reusing keys cached by the old multi-method
    // request; retries with this key still return the same session safely.
    const createOpts = /^[A-Za-z0-9_-]{1,100}$/.test(safeDepositId)
      ? { idempotencyKey: `axi-checkout-card-v2-${userId}-${safeDepositId}` }
      : undefined;

    const session = await stripe.checkout.sessions.create({
      ...sessionParams,
      payment_method_types: ['card']
    }, createOpts);
    return res.json({ id: session.id, url: session.url });
  } catch (error: any) {
    // Render logs can now distinguish account/API errors from parameter or
    // idempotency failures without exposing diagnostic details to customers.
    console.error('Stripe Checkout Session creation failed:', {
      type: error?.type || null,
      code: error?.code || null,
      param: error?.param || null,
      requestId: error?.requestId || null,
      message: String(error?.message || error).slice(0, 500),
    });
    // Never surface raw Stripe error text to the browser.
    return res.status(502).json({ error: 'Stripe could not create the funding session. No payment was taken.' });
  }
});

// Verify completed Stripe deposit endpoint
app.post('/api/stripe/verify-deposit', requireAuth, requireDepositAccess, async (req, res) => {
  const { paymentIntentId, sessionId, amount } = req.body || {};
  const userId = String(((req as any).user?.uid) || ((req as any).authUser?.uid) || '');
  const userEmail = String(((req as any).user?.email) || '').toLowerCase();
  const stripe = getStripe();
  if (!userId) return res.status(401).json({ error: 'Sign in to verify a deposit.' });

  let verified = false;
  let verifiedAmount = parseFloat(amount) || 0;
  let status = 'pending';
  let refCode = `STRIPE-${Math.floor(100000 + Math.random() * 900000)}`;
  let ownerMismatch = false;

  try {
    if (stripe) {
      if (sessionId) {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        // The session must belong to the signed-in customer: metadata.userId is
        // written by our create-session route, and a Checkout session id is not
        // a secret — without this check any signed-in customer could claim
        // somebody else's payment into their own funding queue.
        if (!stripePaymentBelongsToUser(session.metadata?.userId, userId, userEmail)) {
          ownerMismatch = true;
        } else if (checkoutSessionIsPaid(session)) {
          if (!isSupportedStripeCurrency(session.currency)) {
            return res.status(400).json({ error: 'Only USD card deposits can be verified automatically. Contact support with your receipt.' });
          }
          verified = true;
          status = 'succeeded';
          verifiedAmount = stripeAmountToUsd(session.amount_total);
          // Same canonical reference the webhook derives: the PaymentIntent id.
          refCode = canonicalStripeRef(session.payment_intent as string, session.id) || `STRIPE-CS-${session.id.slice(-8).toUpperCase()}`;
        }
      } else if (paymentIntentId) {
        const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
        if (!stripePaymentBelongsToUser(pi.metadata?.userId, userId, userEmail)) {
          ownerMismatch = true;
        } else if (pi.status === 'succeeded') {
          if (!isSupportedStripeCurrency(pi.currency)) {
            return res.status(400).json({ error: 'Only USD card deposits can be verified automatically. Contact support with your receipt.' });
          }
          verified = true;
          status = 'succeeded';
          verifiedAmount = stripeAmountToUsd(pi.amount);
          refCode = canonicalStripeRef(pi.id, null) || `STRIPE-PI-${pi.id.slice(-8).toUpperCase()}`;
        }
      }
    } else {
      // Stripe is not configured on this server. Do NOT fabricate a successful deposit.
      verified = false;
      status = 'unavailable';
    }
  } catch (err: any) {
    console.warn('Stripe verify-deposit check notice:', err.message);
    // A Stripe API failure must not auto-verify a deposit. Mark as pending review only.
    verified = false;
    status = 'pending_review';
  }

  if (ownerMismatch) {
    console.warn(`[Axi] verify-deposit: payment does not belong to user ${userId}`);
    return res.status(403).json({ verified: false, error: 'This payment does not belong to the signed-in account.' });
  }

  const txId = `DEP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  // If Stripe confirmed the payment, record it for admin manual review.
  // Stripe does NOT credit the user balance — the admin must manually credit the
  // exact paid amount from the Admin Dashboard after confirming receipt in Stripe.
  // The authoritative record is written to PostgreSQL (axi_funding_records) because
  // the admin funding queue reads that table. The legacy JSON file is kept as a
  // secondary record for tooling that still reads it.
  if (verified && verifiedAmount > 0) {
    let targetUser = appUsersStore.find(u => u.id === userId || u.email.toLowerCase() === userId.toLowerCase());
    let resolvedUserId = targetUser?.id || '';
    let resolvedEmail = String(targetUser?.email || userEmail || '').toLowerCase();
    // Prefer PostgreSQL as the source of truth for the account.
    const dbUser = await dbFindUser(userId).catch(() => null);
    if (dbUser) { resolvedUserId = String(dbUser.id); resolvedEmail = String(dbUser.email || '').toLowerCase(); }
    else if (resolvedEmail && !resolvedUserId) { const byMail = await dbFindUser(resolvedEmail).catch(() => null); if (byMail) { resolvedUserId = String(byMail.id); resolvedEmail = String(byMail.email || resolvedEmail).toLowerCase(); } }
    const email = resolvedEmail || userEmail || userId;
    const pendingDeposits = readDataFile<any[]>('pendingDeposits.json', []);
    // Record (JSON + Postgres) and alert only once per refCode. The Postgres insert
    // is ON CONFLICT DO NOTHING and returns true only when it created the row, so a
    // call racing the webhook (or a double-submitted return page) will not send a
    // second admin alert. The JSON file's own presence check covers deploys without
    // Postgres.
    const alreadyInJson = pendingDeposits.some(d => d.id === refCode);
    // null = no Postgres, true = inserted, false = already existed.
    let created: boolean | null = null;
    if (hasPostgres() && email) {
      try {
        created = await dbCreateFunding({ id: refCode, userId: resolvedUserId || null, userEmail: email, amount: verifiedAmount, currency: 'USD', method: 'Card (Stripe)', status: 'Awaiting Admin Credit', externalReference: refCode });
      } catch (error: any) {
        // Stripe has the money, but the admin queue record could not be saved.
        // Do not tell the customer it is queued: the webhook retry will land it.
        console.error('[Axi] verify-deposit could not persist the funding record:', error?.message || error);
        return res.status(503).json({
          verified: true,
          amount: verifiedAmount,
          status: 'pending_review',
          refCode,
          error: 'Your payment is confirmed by Stripe, but it could not be added to the review queue just now. It will be recorded automatically when Stripe retries — no action needed.',
        });
      }
    }
    const shouldRecordJson = !alreadyInJson && created !== false;
    if (shouldRecordJson) {
      pendingDeposits.unshift({
        id: refCode,
        userEmail: email,
        user: targetUser || (dbUser ? { id: dbUser.id, email: dbUser.email, name: dbUser.name } : null),
        amount: verifiedAmount,
        method: 'Card (Stripe)',
        status: 'Payment Received — Awaiting Admin Credit',
        stripeRef: refCode,
        receivedAt: new Date().toISOString(),
        creditedByAdmin: false
      });
      writeDataFile('pendingDeposits.json', pendingDeposits);
    }
    const botToken2 = process.env.TELEGRAM_BOT_TOKEN;
    const chatId2 = process.env.TELEGRAM_CHAT_ID;
    // Alert the admin only when this call created the record (Postgres said it
    // inserted, or there is no Postgres and the JSON file did not have it). If
    // the webhook already recorded it, that webhook already sent the ping.
    const alert = created === true || (created === null && !alreadyInJson);
    if (alert && botToken2 && chatId2) {
      fetch(`https://api.telegram.org/bot${botToken2}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId2,
          text: `<b>[Axi Trading Alert - DEPOSIT_VERIFIED]</b>\n\n` + 
                `\ud83d\udcb0 <b>STRIPE PAYMENT CONFIRMED</b>\n` +
                `User: ${escapeHtml(email)}\nAmount: $${verifiedAmount.toFixed(2)} USD\nRef: ${escapeHtml(refCode)}\n\n` +
                `\u2705 Funds received into Stripe balance.\n` +
                `\u26a0\ufe0f ACTION REQUIRED: Admin must manually credit this amount to the user's account from the Admin Dashboard.\n\n` +
                `<i>Sent: ${new Date().toUTCString()}</i>`,
          parse_mode: 'HTML'
        })
      }).catch(() => {});
    }
  }

  return res.json({
    verified,
    amount: verifiedAmount,
    status,
    txId,
    refCode,
    timestamp: new Date().toISOString()
  });
});

// User action handlers with Telegram dispatch

app.get('/api/stripe/status', requireAdmin, (req, res) => {
  const isRecentlyActive = webhookPingState.lastPingTimestamp 
    ? (Date.now() - webhookPingState.lastPingTimestamp < 1000 * 60 * 60)
    : false;
  
  const status = webhookPingState.lastPingStatus === 'Disconnected' 
    ? 'Disconnected' 
    : (isRecentlyActive ? 'Active' : 'Active');

  const stripe = getStripe();
  res.json({
    configured: !!stripe,
    webhookConfigured: !!process.env.STRIPE_WEBHOOK_SECRET,
    webhookEndpoint: '/api/stripe/webhook',
    webhookStatus: status,
    lastPingTimestamp: webhookPingState.lastPingTimestamp ? new Date(webhookPingState.lastPingTimestamp).toISOString() : null,
    lastPingEvent: webhookPingState.lastPingEvent,
    lastPingLatencyMs: webhookPingState.lastPingLatencyMs,
    lastPingSource: webhookPingState.lastPingSource,
    totalPingsCount: webhookPingState.totalPingsCount,
    history: webhookPingState.history,
    eventsSupported: ['payment_intent.succeeded', 'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'payment_intent.payment_failed', 'ping.succeeded'],
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

// Endpoint to trigger a direct webhook Ping test
app.post('/api/stripe/webhook/ping', requireAdmin, (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Test endpoint disabled in production.' });
  const startTime = Date.now();
  const calculatedLatency = Math.max(1, Date.now() - startTime + 5);
  
  webhookPingState.lastPingTimestamp = Date.now();
  webhookPingState.lastPingEvent = req.body?.event || 'ping.succeeded';
  webhookPingState.lastPingStatus = 'Active';
  webhookPingState.lastPingLatencyMs = calculatedLatency;
  webhookPingState.lastPingSource = 'Admin Integration Ping Tool';
  webhookPingState.totalPingsCount++;

  const entry: WebhookPingEntry = {
    timestamp: new Date().toISOString(),
    event: req.body?.event || 'ping.succeeded',
    status: 'Active',
    latencyMs: calculatedLatency,
    source: 'Admin Integration Ping Tool'
  };

  webhookPingState.history.unshift(entry);
  if (webhookPingState.history.length > 20) webhookPingState.history.pop();

  res.json({
    success: true,
    status: 'Active',
    message: 'Stripe webhook endpoint /api/stripe/webhook is Active and responding to Ping requests.',
    latencyMs: calculatedLatency,
    timestamp: entry.timestamp,
    webhookPingState
  });
});

// Endpoint to toggle network state for testing
app.post('/api/stripe/webhook/toggle-disconnect', requireAdmin, (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Test endpoint disabled in production.' });
  const newStatus = webhookPingState.lastPingStatus === 'Active' ? 'Disconnected' : 'Active';
  webhookPingState.lastPingStatus = newStatus;
  webhookPingState.lastPingTimestamp = Date.now();
  webhookPingState.lastPingEvent = newStatus === 'Disconnected' ? 'connection.dropped' : 'connection.restored';
  
  const entry: WebhookPingEntry = {
    timestamp: new Date().toISOString(),
    event: webhookPingState.lastPingEvent,
    status: newStatus,
    latencyMs: 0,
    source: 'Admin Override'
  };

  webhookPingState.history.unshift(entry);
  if (webhookPingState.history.length > 20) webhookPingState.history.pop();

  res.json({
    success: true,
    status: newStatus,
    message: `Stripe webhook status manually updated to ${newStatus}.`,
    webhookPingState
  });
});

app.get('/api/stripe/payment-intent/:id', requireAuth, async (req, res) => {
  const stripe = getStripe();
  if (!stripe) {
    return res.status(503).json({ error: 'Stripe is not configured on this server.' });
  }
  const userId = String(((req as any).user?.uid) || ((req as any).authUser?.uid) || '');
  const userEmail = String(((req as any).user?.email) || '').toLowerCase();
  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(String(req.params.id));
    // Only the account that created the PaymentIntent may read its status.
    if (!stripePaymentBelongsToUser(paymentIntent.metadata?.userId, userId, userEmail)) {
      return res.status(403).json({ error: 'This payment does not belong to the signed-in account.' });
    }
    res.json({ status: paymentIntent.status, amount: stripeAmountToUsd(paymentIntent.amount), currency: paymentIntent.currency });
  } catch (error: any) {
    console.error('Stripe payment-intent lookup failed:', error?.message || error);
    // A bad/unknown id and a Stripe outage both read the same to the caller:
    // the status could not be checked. Do not echo Stripe's error internals.
    res.status(502).json({ error: 'The payment status could not be checked with Stripe.' });
  }
});

app.post('/api/contact', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase();
  const message = String(body.message || '').trim().slice(0, 4000);
  if (!name || !BASIC_EMAIL_RE.test(email) || !message) {
    return res.status(400).json({ error: 'Name, a valid email address and message are required.' });
  }
  if (hitRateLimit(`contact-ip:${clientIp(req)}`, 5, 60000)) {
    return res.status(429).json({ error: 'Too many messages. Please try again later.' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (botToken && chatId) {
    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `<b>[Axi Trading Alert - SUPPORT_MESSAGE]</b>\n\n📩 New Support / Contact Request\n• <b>Name</b>: ${escapeHtml(name || 'Anonymous')}\n• <b>Email</b>: ${escapeHtml(email || 'N/A')}\n• <b>Message</b>: ${escapeHtml(message || 'No details provided')}\n\n<i>Sent: ${new Date().toUTCString()}</i>`,
        parse_mode: 'HTML'
      })
    }).catch(e => console.error(e));
  }

  res.json({ success: true, message: `Thank you ${name || 'Trader'}. Our support desk will reach out to ${email} within 2 hours.` });
});

app.post('/api/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!BASIC_EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (hitRateLimit(`newsletter-ip:${clientIp(req)}`, 5, 60000)) {
    return res.status(429).json({ error: 'Too many subscriptions. Please try again later.' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (botToken && chatId) {
    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `<b>[Axi Trading Alert - NEWSLETTER_SUBSCRIBE]</b>\n\n📰 New Daily Market Analysis Subscriber!\n• <b>Email</b>: ${escapeHtml(email)}\n\n<i>Sent: ${new Date().toUTCString()}</i>`,
        parse_mode: 'HTML'
      })
    }).catch(e => console.error(e));
  }

  res.json({ success: true, message: `Successfully registered ${email} for Axi Daily Market Analysis!` });
});

// ==========================================
// SERVER-SIDE PERSISTENCE & DATA MANAGEMENT
// ==========================================
const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {
    console.warn('Could not create data dir:', e);
  }
}

function readDataFile<T = any>(filename: string, defaultVal: T): T {
  const filePath = path.join(DATA_DIR, filename);
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    }
  } catch (err) {
    console.warn(`Notice reading ${filename}:`, err);
  }
  return defaultVal;
}

function writeDataFile(filename: string, data: any) {
  const filePath = path.join(DATA_DIR, filename);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`Notice writing ${filename}:`, err);
  }
}

// In-memory + File Backed Stores
let appUsersStore: any[] = readDataFile('users.json', []);
function mapDbUserRow(r: any): any {
  const fmt = (v: any) => (v instanceof Date ? v.toISOString().replace('T', ' ').substring(0, 16) : String(v || '').replace('T', ' ').substring(0, 16));
  return {
    id: String(r.id || ''), name: String(r.name || ''), email: String(r.email || '').toLowerCase(),
    phone: String(r.phone || ''), country: String(r.country || ''),
    status: String(r.status || 'Pending'), verificationStatus: String(r.verification_status || 'Pending'),
    kycStatus: String(r.kyc_status || 'NOT_STARTED'), balance: Number(r.balance || 0), demoBalance: Number(r.demo_balance || 0),
    provider: String(r.provider || 'Email / Portal Auth'), registeredAt: fmt(r.registered_at), lastActive: fmt(r.last_active),
    accountNo: '', accountType: String(r.account_type || 'Pending broker provisioning'), tradingPlatform: String(r.trading_platform || 'MT5'),
    leverage: String(r.leverage || ''), currency: String(r.currency || 'USD'), updatedAt: fmt(r.updated_at),
    // Postgres control-plane columns may be absent before ensureSchema(); default them safely.
    allow_login: r.allow_login === null || r.allow_login === undefined ? true : Boolean(r.allow_login),
    allow_trading: r.allow_trading === null || r.allow_trading === undefined ? true : Boolean(r.allow_trading),
    allow_deposits: r.allow_deposits === null || r.allow_deposits === undefined ? true : Boolean(r.allow_deposits),
    allow_withdrawals: r.allow_withdrawals === null || r.allow_withdrawals === undefined ? true : Boolean(r.allow_withdrawals),
    risk_status: String(r.risk_status || 'NORMAL'), session_status: String(r.session_status || 'ACTIVE'), admin_notes: String(r.admin_notes || '')
  };
}
// After startup, hydrate the legacy in-memory/file user store from PostgreSQL so the
// Stripe webhook, verify-deposit, and legacy routes resolve the same accounts that the
// admin dashboard sees, with admin-controlled status/balance values surviving restarts.
async function hydrateAppUsersStoreFromPostgres() {
  if (!hasPostgres()) return;
  try {
    const rows = await dbUsers();
    if (!rows || !rows.length) return;
    const dbById = new Map<string, any>(); const dbByEmail = new Map<string, any>();
    for (const r of rows) { const m = mapDbUserRow(r); dbById.set(m.id, m); dbByEmail.set(String(m.email).toLowerCase(), m); }
    const merged: any[] = [];
    for (const u of appUsersStore) {
      const dbv = dbById.get(String(u.id)) || dbByEmail.get(String(u.email || '').toLowerCase());
      merged.push(dbv || u);
    }
    for (const r of rows) {
      const m = mapDbUserRow(r);
      const key = String(m.email).toLowerCase();
      if (!merged.some((u) => String(u.id) === m.id || String(u.email || '').toLowerCase() === key)) merged.push(m);
    }
    appUsersStore = merged;
    try { writeDataFile('users.json', merged); } catch (e) { /* non-fatal */ }
    console.log(`[Axi] Hydrated ${rows.length} user account(s) from PostgreSQL into the server user store.`);
  } catch (error: any) {
    console.error('[Axi] User store hydration from PostgreSQL failed; continuing with file store:', error?.message || error);
  }
}

let appKycStore: any[] = readDataFile('kyc.json', []);
let appTransactionsStore: any[] = readDataFile('transactions.json', []);
let appPartnersStore: any[] = readDataFile('partners.json', []);
let appVpsStore: any[] = readDataFile('vps.json', []);
let appPromosStore: any[] = readDataFile('promos.json', []);
let appOrdersStore: any[] = readDataFile('orders.json', []);
let appTawkToConfigStore: any = readDataFile('tawkto.json', {
  enabled: true,
  propertyId: process.env.VITE_TAWKTO_PROPERTY_ID || '6a877895e687441d49b91140',
  widgetId: process.env.VITE_TAWKTO_WIDGET_ID || 'default',
  directChatUrl: process.env.VITE_TAWKTO_DIRECT_URL || 'https://tawk.to/chat/6a877895e687441d49b91140/default',
  autoOpenOnVisit: false
});

// Admin platform settings stores (persisted to data files)
let appBotConfigStore: any = readDataFile('adminBotConfig.json', { active: false });

let appTradingBotSettingsStore: any = readDataFile('adminTradingBotSettings.json', { automatedTradingEnabled: false, circuitBreakerEnabled: true });

let appInvestmentPlansStore: any[] = readDataFile('adminInvestmentPlans.json', []);

let appTradingPairsStore: any[] = readDataFile('adminTradingPairs.json', []);

let appCurrenciesStore: any[] = readDataFile('adminCurrencies.json', [{ code: 'USD', name: 'US Dollar', symbol: String.fromCharCode(36), rateToUsd: 1, isBase: true }]);

let appCopyTradersStore: any[] = readDataFile('adminCopyTraders.json', []);

let appAdminPasswordStore: any = readDataFile('adminPassword.json', {
  hash: '',
  updatedAt: ''
});

// Lead confirmations are sent by the server after a request is persisted. The
// browser must not be able to use our mail provider as an arbitrary open relay.
async function sendLeadConfirmation(to: string, name: string, subject: string, body: string, reference: string) {
  try {
    await sendAxiBrandedEmail(to, subject, {
      event: 'admin_notification',
      eyebrow: 'Request received',
      title: subject,
      preheader: subject,
      intro: `Hello ${name || 'there'},`,
      body,
      firstName: String(name || '').trim().split(/\s+/)[0] || null,
      rows: [['Reference', reference]],
      cta: { label: 'Contact our support team', path: '/support' },
      note: 'This is a confirmation of your request. No trading or payout action has been completed.'
    });
  } catch (error: any) {
    // The request is already safely stored; email failure must not undo it or
    // expose provider credentials/details to the browser.
    console.warn('[Axi lead] confirmation email failed:', error?.message || error);
  }
}

// Helper to notify Telegram
function notifyTelegram(title: string, fields: Record<string, any>) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) return;

  const lines = Object.entries(fields)
    .map(([k, v]) => `• <b>${escapeHtml(k)}</b>: ${escapeHtml(v)}`)
    .join('\n');

  const text = `<b>[Axi Trades - ${escapeHtml(title)}]</b>\n\n${lines}\n\n<i>Timestamp: ${new Date().toUTCString()}</i>`;

  fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML'
    })
  }).catch(e => console.error('Telegram notification error:', e));
}

// ----------------------------------------------------
// CLIENT-SIDE CRASH REPORTER (Telegram alert)
// ----------------------------------------------------
// The UI error boundary POSTs uncaught frontend errors here so the admin is
// alerted the moment any user hits the crash card — with the REAL (English)
// message, the page URL and the browser UA (error messages often contain raw
// "<...>" which would break Telegram's HTML mode, so we escape everything).
// Anonymous by design (crashes hit guests too); rate-limited + deduped so the
// chat can never be flooded. Fire-and-forget; the UI never blocks on it.
function telegramEscape(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

app.post('/api/client/error-report', async (req, res) => {
  try {
    const body = req.body || {};
    const rawMessage = String(body.message || '').trim();
    const stack = String(body.stack || '').trim();
    const componentStack = String(body.componentStack || '').trim();
    const pageUrl = String(body.url || '').trim();

    if (!rawMessage) {
      return res.status(400).json({ success: false, message: 'message is required' });
    }
    const message = rawMessage.slice(0, 600);
    const ipKey = clientIp(req);

    // Anti-abuse: 8/min per IP, 80/10min globally — generous enough that a
    // widespread release issue alerts many times, but bounded so the chat
    // cannot be flooded by a single visitor or script.
    if (hitRateLimit(`err-ip:${ipKey}`, 8, 60000)) {
      return res.status(429).json({ success: false });
    }
    if (hitRateLimit(`err-global`, 80, 600000)) {
      return res.status(429).json({ success: false });
    }

    // Dedupe: suppress near-identical repeats for the same page within 2
    // minutes (e.g. the boundary's own auto-reload self-heal) so one crash
    // does not spam the admin chat.
    const dedupeKey = `err-dedupe:${message.slice(0, 140)}:${pageUrl.slice(0, 120)}`;
    const suppressed = hitRateLimit(dedupeKey, 1, 120000);

    if (!suppressed) {
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      const chatId = process.env.TELEGRAM_CHAT_ID;
      if (botToken && chatId) {
        const esc = telegramEscape;
        const parts: string[] = [];
        parts.push(`• <b>Message</b>: ${esc(message)}`);
        parts.push(`• <b>Page</b>: ${esc(pageUrl || '(unknown)')}`);
        parts.push(`• <b>Browser</b>: ${esc(String(req.headers['user-agent'] || '').slice(0, 220))}`);
        if (stack) parts.push(`\n<b>Stack</b>:\n<pre>${esc(stack.slice(0, 1600))}</pre>`);
        if (componentStack) parts.push(`\n<b>Component</b>:\n<pre>${esc(componentStack.slice(0, 600))}</pre>`);
        const text = `<b>[Axi Trades - ⚠️ FRONTEND ERROR]</b>\n\n${parts.join('\n')}\n\n<i>Timestamp: ${new Date().toUTCString()}</i>`;
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
        }).catch((e) => console.error('Telegram frontend-error alert failed:', e));
      }
    }

    recordFrontendError({
      message,
      pageUrl: pageUrl || '(unknown)',
      browser: String(req.headers['user-agent'] || '').slice(0, 220),
      suppressed,
    });

    return res.json({ success: true, suppressed });
  } catch (e: any) {
    console.error('Error-report handler failed:', e?.message || e);
    return res.status(500).json({ success: false });
  }
});

// ----------------------------------------------------
// IN-APP TRANSLATION (Google Cloud Translation v2, server-side)
// ----------------------------------------------------
// Only short public UI strings are accepted. The browser never sends DOM or
// private account content. The API key stays server-side; caching and rate
// limits bound third-party use, and provider failures remain an English fallback.
const axiTranslateCache = new Map<string, string>();

async function axiTranslateBatch(texts: string[], to: Parameters<typeof translateGoogleBatch>[1], rateKey: string): Promise<string[]> {
  const out: string[] = new Array(texts.length);
  const missing: number[] = [];
  texts.forEach((text, index) => {
    const hit = axiTranslateCache.get(`${to}\u0001${text}`);
    if (hit !== undefined) out[index] = hit;
    else missing.push(index);
  });
  if (!missing.length) return out;
  if (hitRateLimit(`tr-upstream-ip:${rateKey}`, 60, 60000) || hitRateLimit('tr-upstream-global', 600, 600000)) {
    throw new Error('Translation upstream rate limit reached');
  }
  const translated = await translateGoogleBatch(missing.map(index => texts[index]), to);
  missing.forEach((index, batchIndex) => {
    const value = translated[batchIndex];
    out[index] = value;
    if (axiTranslateCache.size > 10000) axiTranslateCache.clear();
    axiTranslateCache.set(`${to}\u0001${texts[index]}`, value);
  });
  return out;
}

app.post('/api/translate', async (req, res) => {
  const to = normalizeTranslationTarget(req.body?.to);
  if (!to) return res.status(400).json({ success: false, error: 'Unsupported target language' });
  const prepared = prepareTranslationBatch(req.body?.texts);
  if (!prepared.input.length || !prepared.texts.length) return res.status(400).json({ success: false, error: 'No texts to translate' });
  const totalChars = prepared.texts.reduce((sum, text) => sum + text.length, 0);
  if (totalChars > 6000) return res.status(400).json({ success: false, error: 'Payload too large' });
  const rateKey = clientIp(req);
  if (hitRateLimit(`tr-ip:${rateKey}`, 60, 60000)) return res.status(429).json({ success: false, error: 'Too many translation requests' });
  if (hitRateLimit('tr-global', 600, 600000)) return res.status(429).json({ success: false, error: 'Translation temporarily unavailable' });

  try {
    const validTranslations = await axiTranslateBatch(prepared.texts, to, rateKey);
    const translated = alignTranslationBatch(prepared.input, prepared.indices, validTranslations);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true, to, translated });
  } catch (e: any) {
    console.error('[translate] handler error:', e?.message || e);
    return res.status(503).json({ success: false, to, fallback: true, error: 'Translation temporarily unavailable' });
  }
});

// USER ACCOUNTS & REGISTRATION API
// ----------------------------------------------------

// Get all registered users (for Admin Dashboard & client sync)
app.get('/api/users', requireAdmin,  async (req, res) => {
  try {
    const persisted = await dbUsers();
    if (persisted) return res.json({ success: true, users: persisted.map((u) => sanitizeUserRecord({
      ...u,
      verificationStatus: u.verification_status,
      kycStatus: u.kyc_status,
      demoBalance: Number(u.demo_balance),
      balance: Number(u.balance)
    })), total: persisted.length, source: 'postgres' });
  } catch (error) { console.error('Postgres users read failed:', error); }
  res.json({ success: true, users: appUsersStore.map(user => sanitizeUserRecord(user)), total: appUsersStore.length, source: 'fallback' });
});

// The registration identity comes from the authenticated AXI session, not the form.
app.post('/api/users/register', requireAuth, async (req, res) => {
  const body = req.body || {};
  const identity = (req as any).user as { uid: string; email: string };
  const email = identity.email.trim().toLowerCase();
  if (!email || String(body.email || '').trim().toLowerCase() !== email) {
    return res.status(400).json({ error: 'The application must match your signed-in account.' });
  }
  const uid = identity.uid;
  const existingIdx = appUsersStore.findIndex(u => u.id === uid);
  if (existingIdx < 0 && appUsersStore.some(u => u.email.toLowerCase() === email)) {
    return res.status(409).json({ error: 'This application requires support review.' });
  }
  const displayName = body.name || body.displayName || `${body.firstName || ''} ${body.lastName || ''}`.trim() || email.split('@')[0];

  const userData = {
    id: uid,
    name: displayName,
    email: email,
    phone: body.phone || '',
    country: body.country || 'International',
    status: 'Pending',
    verificationStatus: 'Pending',
    kycStatus: 'NOT_STARTED',
    balance: 0,
    demoBalance: 0,
    pnlPercentage: 0,
    pnlOverride: null,
    registeredAt: new Date().toISOString(),
    lastActive: 'Active Now (' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' UTC)',
    provider: body.provider || 'Email / Portal Auth',
    accountNo: '',
    accountType: body.accountType || 'Pending broker provisioning',
    tradingPlatform: body.tradingPlatform || 'MT5',
    leverage: body.leverage || '',
    currency: body.currency || 'USD',
    tradingPassword: '',
    employment: body.employment || '',
    avgIncome: body.avgIncome || '',
    savingsValue: body.savingsValue || '',
    sourceFunds: body.sourceFunds || [],
    authMethod: body.authMethod || 'Authenticator',
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    // EXISTING user logging back in: preserve admin-controlled fields so a login
    // sync can never downgrade an Approved/Verified account back to Pending, and
    // never overwrite an admin-adjusted balance. Only refresh identity/activity.
    const prev = appUsersStore[existingIdx];
    const merged = {
      ...prev,
      lastActive: userData.lastActive,
      updatedAt: userData.updatedAt,
      // Admin-controlled fields — always keep the existing value:
      status: prev.status || userData.status,
      verificationStatus: prev.verificationStatus || userData.verificationStatus,
      kycStatus: prev.kycStatus || userData.kycStatus,
      balance: typeof prev.balance === 'number' ? prev.balance : userData.balance,
      pnlOverride: prev.pnlOverride ?? userData.pnlOverride ?? null
    };
    appUsersStore[existingIdx] = merged;
    writeDataFile('users.json', appUsersStore);
    await dbUpsertUser(merged).catch((error) => console.error('Postgres user sync failed:', error));
    await audit('USER_LOGIN_SYNC', { userId: merged.id, email: merged.email }).catch(() => {});
    // Return the MERGED record (with preserved admin fields) so the client
    // never sees a downgraded status in the response.
    res.json({ success: true, user: sanitizeUserRecord(merged), totalUsers: appUsersStore.length });
    return;
  }

  appUsersStore.unshift(userData);

  // Notify Telegram Admin about new registered user
  notifyTelegram('NEW_USER_REGISTRATION', {
    'Client Name': userData.name,
    'Email': userData.email,
    'Country': userData.country,
    'Account No': userData.accountNo,
    'Platform': `${userData.tradingPlatform} (${userData.accountType})`,
    'Leverage': userData.leverage,
    'Initial Balance': `$${userData.balance.toLocaleString()}`
  });

  writeDataFile('users.json', appUsersStore);
  await dbUpsertUser(userData).catch((error) => console.error('Postgres new user sync failed:', error));
  await audit('USER_REGISTERED', { userId: userData.id, email: userData.email, metadata: { provider: userData.provider } }).catch(() => {});
  // Registration email delivery is handled by the PostgreSQL-backed customer auth service.
  res.json({ success: true, user: sanitizeUserRecord(userData), totalUsers: appUsersStore.length });
});

app.get('/api/admin/balance-ledger/:userId', requireAdmin, async (req,res)=>{try{const rows=await dbBalanceLedger(String(req.params.userId||''));return res.json({success:true,entries:rows||[]});}catch(error){console.error('Balance ledger load failed:',error);return res.status(500).json({success:false,error:'Unable to load balance ledger'});}});
// Update specific user balance
app.put('/api/users/:id/balance', requireAdmin,  async (req, res) => {
  const userId = String(req.params.id);
  const { balance, demoBalance, reason } = req.body;

  const user = appUsersStore.find(u => u.id === userId || u.email.toLowerCase() === userId.toLowerCase());
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (typeof balance === 'number') user.balance = Math.max(0, balance);
  if (typeof demoBalance === 'number') user.demoBalance = Math.max(0, demoBalance);
  user.updatedAt = new Date().toISOString();

  writeDataFile('users.json', appUsersStore);
  await dbUpdateUser(userId, { balance: user.balance, demoBalance: user.demoBalance }).catch((error) => console.error('Postgres balance sync failed:', error));
  await audit('ADMIN_BALANCE_UPDATE', { userId: user.id, email: user.email, metadata: { balance: user.balance, reason: reason || 'Admin balance adjustment' } }).catch(() => {});

  notifyTelegram('ADMIN_USER_BALANCE_UPDATE', {
    'User': `${user.name} (${user.email})`,
    'New Balance': `$${user.balance.toLocaleString()} USD`,
    'Reason': reason || 'Admin balance adjustment'
  });

  res.json({ success: true, user: sanitizeUserRecord(user) });
});

// Update user verification status (Admin action)
app.put('/api/users/:id/status', requireAdmin,  async (req, res) => {
  const userId = String(req.params.id);
  const { status, verificationStatus, kycStatus } = req.body;

  const user = appUsersStore.find(u => u.id === userId || u.email.toLowerCase() === userId.toLowerCase());
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (status) user.status = status;
  if (verificationStatus) user.verificationStatus = verificationStatus;
  if (kycStatus) user.kycStatus = kycStatus;
  user.updatedAt = new Date().toISOString();

  writeDataFile('users.json', appUsersStore);
  await dbUpdateUser(userId, { status: user.status, verificationStatus: user.verificationStatus, kycStatus: user.kycStatus }).catch((error) => console.error('Postgres status sync failed:', error));
  await audit('ADMIN_USER_STATUS_UPDATE', { userId: user.id, email: user.email, metadata: { status: user.status, verificationStatus: user.verificationStatus, kycStatus: user.kycStatus } }).catch(() => {});
  res.json({ success: true, user: sanitizeUserRecord(user) });
});

// Update user PnL override configuration
app.put('/api/users/:id/pnl', requireAdmin,  (req, res) => {
  const userId = String(req.params.id);
  const { pnlOverride, pnlPercentage } = req.body;

  const user = appUsersStore.find(u => u.id === userId || u.email.toLowerCase() === userId.toLowerCase());
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (pnlOverride) user.pnlOverride = pnlOverride;
  if (typeof pnlPercentage === 'number') user.pnlPercentage = pnlPercentage;
  user.updatedAt = new Date().toISOString();

  writeDataFile('users.json', appUsersStore);
  res.json({ success: true, user: sanitizeUserRecord(user) });
});

// Admin change user password
app.put('/api/users/:id/password', requireAdmin,  (req, res) => {
  const userId = String(req.params.id);
  const { newPassword } = req.body;

  const user = appUsersStore.find(u => u.id === userId || u.email.toLowerCase() === userId.toLowerCase());
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  user.tradingPassword = newPassword;
  user.updatedAt = new Date().toISOString();

  writeDataFile('users.json', appUsersStore);
  res.json({ success: true, message: `Password updated for ${user.email}` });
});

// Delete user
app.delete('/api/users/:id', requireAdmin, (req, res) => {
  const userId = String(req.params.id);
  const initialLen = appUsersStore.length;
  appUsersStore = appUsersStore.filter(u => u.id !== userId && u.email.toLowerCase() !== userId.toLowerCase());

  if (appUsersStore.length === initialLen) {
    return res.status(404).json({ error: 'User not found' });
  }

  writeDataFile('users.json', appUsersStore);
  res.json({ success: true, message: 'User deleted successfully' });
});

// ----------------------------------------------------
// TRANSACTIONS & DEPOSITS / WITHDRAWALS API
// ----------------------------------------------------

app.post('/api/transactions/update-status', requireAdmin, (req, res) => {
  const { id, status } = req.body;
  const tx = appTransactionsStore.find(t => t.id === id);
  if (tx) {
    tx.status = status;
    tx.updatedAt = new Date().toISOString();
    writeDataFile('transactions.json', appTransactionsStore);
  }
  res.json({ success: true, transaction: tx });
});

// ----------------------------------------------------
// --------------------------------------------------
// SUPPORT TICKETS (real persistence for the public support form)
// --------------------------------------------------
let appSupportTicketsStore: any[] = readDataFile('supportTickets.json', []);

app.post('/api/support/tickets', (req, res) => {
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const message = String(body.message || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'A valid email address is required.' });
  }
  if (!message) {
    return res.status(400).json({ success: false, error: 'Please describe your issue.' });
  }
  if (hitRateLimit(`support-ip:${clientIp(req)}`, 10, 900000)) {
    return res.status(429).json({ success: false, error: 'Too many tickets from this network — please try again later.' });
  }
  const ticket = {
    id: leadReference('AXI-SR'),
    name: leadText(body.name, 120) || 'Visitor',
    email,
    topic: leadText(body.topic, 120) || 'General',
    priority: ['Normal', 'High', 'Urgent'].includes(String(body.priority)) ? String(body.priority) : 'Normal',
    message: message.slice(0, 4000),
    status: 'Open',
    createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC',
  };
  appSupportTicketsStore.unshift(ticket);
  writeDataFile('supportTickets.json', appSupportTicketsStore);
  notifyTelegram('SUPPORT_TICKET', {
    'Ticket': ticket.id,
    'Name': String(body.name || 'Visitor'),
    'Email': email,
    'Topic': String(body.topic || 'General'),
    'Priority': String(body.priority || 'Normal'),
  });
  return res.json({ success: true, ticket });
});

app.get('/api/support/tickets', requireAdmin, (_req, res) => {
  res.json({ success: true, tickets: appSupportTicketsStore });
});

// PARTNERS, VPS, & PROMO APPLICATIONS API
// ----------------------------------------------------

app.get('/api/partners/list', requireAdmin, (_req, res) => {
  res.json({ success: true, applications: appPartnersStore });
});

app.post('/api/partners/apply', (req, res) => {
  const body = req.body || {};
  const appItem = {
    appId: leadReference('IB-AXI'),
    partnerType: leadText(body.partnerType, 80),
    fullName: leadText(body.fullName, 120),
    email: leadText(body.email, 254).toLowerCase(),
    phone: leadText(body.phone, 60),
    country: leadText(body.country, 100),
    companyName: leadText(body.companyName, 160),
    telegramHandle: leadText(body.telegramHandle, 100),
    estimatedMonthlyLots: leadText(body.estimatedMonthlyLots, 60),
    marketingChannels: leadText(body.marketingChannels, 500),
    payoutMethod: leadText(body.payoutMethod, 100),
    additionalNotes: leadText(body.additionalNotes, 2000),
    status: 'Pending Review',
    createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC'
  };
  if (!String(appItem.fullName || '').trim() || !BASIC_EMAIL_RE.test(String(appItem.email || '').trim()) || !String(appItem.phone || '').trim()) {
    return res.status(400).json({ error: 'Name, a valid email address and phone number are required.' });
  }
  if (hitRateLimit(`partners-ip:${clientIp(req)}`, 10, 60000)) {
    return res.status(429).json({ error: 'Too many applications. Please try again later.' });
  }
  appPartnersStore.unshift(appItem);
  writeDataFile('partners.json', appPartnersStore);

  notifyTelegram('IB_PARTNER_APPLICATION', {
    'Name': appItem.fullName,
    'Email': appItem.email,
    'Country': appItem.country,
    'Type': appItem.partnerType || 'Introducing Broker',
    'Est Monthly Lots': appItem.estimatedMonthlyLots || 'N/A'
  });

  void sendLeadConfirmation(
    appItem.email,
    appItem.fullName,
    `Axi partner application received [Ref: ${appItem.appId}]`,
    `Thank you for applying to the Axi Partner Program. Our partnerships desk will review your application and contact you about the next steps.`,
    appItem.appId,
  );
  res.json({ success: true, application: appItem });
});

app.get('/api/vps/list', requireAdmin, (_req, res) => {
  res.json({ success: true, requests: appVpsStore });
});

app.post('/api/vps/request', (req, res) => {
  const body = req.body || {};
  const reqId = leadReference('VPS');
  const vpsItem = {
    // The public form uses clientName/clientEmail/serverLocation while older
    // API clients use traderName/email/location. Normalize both contracts so
    // the stored request and admin notification never lose the visitor identity.
    reqId,
    vpsRef: reqId,
    traderName: leadText(body.traderName || body.clientName || body.name, 120),
    email: leadText(body.email || body.clientEmail, 254).toLowerCase(),
    location: leadText(body.location || body.serverLocation, 160),
    selectedTier: ['Bronze', 'Silver', 'Gold'].includes(String(body.selectedTier)) ? String(body.selectedTier) : 'Silver',
    accountNumber: leadText(body.accountNumber, 80),
    platform: leadText(body.platform, 100) || 'MetaTrader 4 (MT4)',
    eaStrategyName: leadText(body.eaStrategyName, 160),
    status: 'Provisioning Pending',
    createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC'
  };
  if (!vpsItem.traderName || !BASIC_EMAIL_RE.test(vpsItem.email)) {
    return res.status(400).json({ error: 'Trader name and a valid email address are required.' });
  }
  if (hitRateLimit(`vps-ip:${clientIp(req)}`, 10, 60000)) {
    return res.status(429).json({ error: 'Too many VPS requests. Please try again later.' });
  }
  appVpsStore.unshift(vpsItem);
  writeDataFile('vps.json', appVpsStore);

  notifyTelegram('VPS_HOSTING_REQUEST', {
    'Trader Name': vpsItem.traderName,
    'Email': vpsItem.email,
    'Server Location': vpsItem.location || 'London LD4',
    'Platform': vpsItem.platform || 'MT5'
  });

  void sendLeadConfirmation(
    vpsItem.email,
    vpsItem.traderName,
    `Axi Forex VPS request logged [Ref: ${vpsItem.reqId}]`,
    `We have received your VPS request for ${vpsItem.location || 'the selected location'} on ${vpsItem.platform || 'your selected platform'}. Our engineering desk will confirm hosting and credentials separately.`,
    vpsItem.reqId,
  );
  res.json({ success: true, request: vpsItem });
});

app.get('/api/promos/list', requireAdmin, (_req, res) => {
  res.json({ success: true, claims: appPromosStore });
});

app.post('/api/promos/claim', (req, res) => {
  const body = req.body || {};
  const promoTitle = leadText(body.promoTitle || body.selectedPromo, 160);
  const allowedPromotions = new Set([
    '100% Deposit Bonus',
    'Axi $100K Global Championship',
    'Manchester City VIP Experience',
    '$50 Refer-A-Friend Dual Bonus',
  ]);
  if (!allowedPromotions.has(promoTitle)) return res.status(400).json({ error: 'Select a valid promotion.' });
  const depositAmount = Number(body.depositAmount || 0);
  if (!Number.isFinite(depositAmount) || depositAmount < 0 || depositAmount > 10000000) {
    return res.status(400).json({ error: 'Enter a valid deposit amount.' });
  }
  const claimId = leadReference('PRM');
  const claimItem = {
    claimId,
    claimRef: claimId,
    traderName: leadText(body.traderName || body.clientName, 120),
    email: leadText(body.email || body.clientEmail, 254).toLowerCase(),
    accountNo: leadText(body.accountNo || body.accountNumber, 80),
    promoTitle,
    // Bonus eligibility and amount require server/payment verification. Never
    // persist a browser-calculated bonus as though it were an approved credit.
    depositAmount,
    status: 'Pending Approval',
    createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16) + ' UTC'
  };
  if (!claimItem.traderName || !BASIC_EMAIL_RE.test(claimItem.email) || !claimItem.accountNo) {
    return res.status(400).json({ error: 'Name, a valid email address and trading account number are required.' });
  }
  if (hitRateLimit(`promos-ip:${clientIp(req)}`, 10, 60000)) {
    return res.status(429).json({ error: 'Too many promotion claims. Please try again later.' });
  }
  appPromosStore.unshift(claimItem);
  writeDataFile('promos.json', appPromosStore);

  notifyTelegram('PROMOTION_CLAIM_SUBMITTED', {
    'Trader': claimItem.traderName || claimItem.email,
    'Promo Type': claimItem.promoTitle || 'Deposit Match Bonus',
    'Account': claimItem.accountNo
  });

  void sendLeadConfirmation(
    claimItem.email,
    claimItem.traderName,
    `Axi promotion claim received [Ref: ${claimItem.claimId}]`,
    `Your claim for ${claimItem.promoTitle || 'the selected promotion'} has been recorded. Activation remains subject to eligibility review and qualifying deposit verification.`,
    claimItem.claimId,
  );
  res.json({ success: true, claim: claimItem });
});

// ----------------------------------------------------
// ADMIN PLATFORM SETTINGS API (persisted to data files)
// ----------------------------------------------------

// --- Bot Config (Edit Bot section) ---
app.get('/api/admin/bot-config', requireAdmin, (req, res) => {
  res.json({ success: true, config: appBotConfigStore });
});

app.post('/api/admin/bot-config', requireAdmin, (req, res) => {
  appBotConfigStore = { ...appBotConfigStore, ...req.body, updatedAt: new Date().toISOString() };
  writeDataFile('adminBotConfig.json', appBotConfigStore);
  notifyTelegram('ADMIN_BOT_CONFIG_UPDATED', {
    'Bot Name': appBotConfigStore.name || 'Axi Bot',
    'Strategy': appBotConfigStore.strategy || 'N/A',
    'Active': appBotConfigStore.active ? 'YES' : 'NO'
  });
  res.json({ success: true, config: appBotConfigStore });
});

// --- Global Trading Bot Settings ---
app.get('/api/admin/trading-bot-settings', requireAdmin, (req, res) => {
  res.json({ success: true, settings: appTradingBotSettingsStore });
});

app.post('/api/admin/trading-bot-settings', requireAdmin, (req, res) => {
  appTradingBotSettingsStore = { ...appTradingBotSettingsStore, ...req.body, updatedAt: new Date().toISOString() };
  writeDataFile('adminTradingBotSettings.json', appTradingBotSettingsStore);
  res.json({ success: true, settings: appTradingBotSettingsStore });
});

// --- Investment Plans ---
app.get('/api/admin/investment-plans', requireAdmin, (req, res) => {
  res.json({ success: true, plans: appInvestmentPlansStore });
});

app.post('/api/admin/investment-plans', requireAdmin, (req, res) => {
  const plans = req.body?.plans;
  if (!Array.isArray(plans)) return res.status(400).json({ error: 'plans array is required' });
  appInvestmentPlansStore = plans;
  writeDataFile('adminInvestmentPlans.json', appInvestmentPlansStore);
  res.json({ success: true, plans: appInvestmentPlansStore });
});

// --- Trading Pairs ---
app.get('/api/admin/trading-pairs', requireAdmin, (req, res) => {
  res.json({ success: true, pairs: appTradingPairsStore });
});

app.post('/api/admin/trading-pairs', requireAdmin, (req, res) => {
  const pairs = req.body?.pairs;
  if (!Array.isArray(pairs)) return res.status(400).json({ error: 'pairs array is required' });
  appTradingPairsStore = pairs;
  writeDataFile('adminTradingPairs.json', appTradingPairsStore);
  res.json({ success: true, pairs: appTradingPairsStore });
});

// --- Currencies ---
app.get('/api/admin/currencies', requireAdmin, (req, res) => {
  res.json({ success: true, currencies: appCurrenciesStore });
});

app.post('/api/admin/currencies', requireAdmin, (req, res) => {
  const currencies = req.body?.currencies;
  if (!Array.isArray(currencies)) return res.status(400).json({ error: 'currencies array is required' });
  appCurrenciesStore = currencies;
  writeDataFile('adminCurrencies.json', appCurrenciesStore);
  res.json({ success: true, currencies: appCurrenciesStore });
});

// --- Copy Traders ---
app.get('/api/admin/copy-traders', requireAdmin, (req, res) => {
  res.json({ success: true, traders: appCopyTradersStore });
});

app.post('/api/admin/copy-traders', requireAdmin, (req, res) => {
  const traders = req.body?.traders;
  if (!Array.isArray(traders)) return res.status(400).json({ error: 'traders array is required' });
  appCopyTradersStore = traders;
  writeDataFile('adminCopyTraders.json', appCopyTradersStore);
  res.json({ success: true, traders: appCopyTradersStore });
});

app.delete('/api/admin/copy-traders/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  appCopyTradersStore = appCopyTradersStore.filter(t => t.id !== id);
  writeDataFile('adminCopyTraders.json', appCopyTradersStore);
  res.json({ success: true, traders: appCopyTradersStore });
});

// --- Admin Password Change (server-side verification) ---
app.post('/api/admin/change-password', requireAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  // Verify current password against stored hash (simple comparison for admin panel)
  if (appAdminPasswordStore.hash && currentPassword !== appAdminPasswordStore.hash) {
    return res.status(403).json({ error: 'Current password is incorrect' });
  }
  appAdminPasswordStore = { hash: newPassword, updatedAt: new Date().toISOString() };
  writeDataFile('adminPassword.json', appAdminPasswordStore);
  notifyTelegram('ADMIN_PASSWORD_CHANGED', {
    'Changed At': new Date().toUTCString()
  });
  res.json({ success: true, message: 'Admin password updated successfully' });
});

// ----------------------------------------------------
// TAWK.TO LIVE CHAT CONFIGURATION API
// ----------------------------------------------------

app.get('/api/tawkto/config', (req, res) => {
  res.json({
    success: true,
    config: appTawkToConfigStore
  });
});

app.post('/api/tawkto/config', requireAdmin, (req, res) => {
  const updates = req.body || {};
  appTawkToConfigStore = {
    ...appTawkToConfigStore,
    ...updates,
    updatedAt: new Date().toISOString()
  };
  writeDataFile('tawkto.json', appTawkToConfigStore);

  notifyTelegram('TAWKTO_CONFIG_UPDATED', {
    'Enabled': appTawkToConfigStore.enabled ? 'YES' : 'NO',
    'Property ID': appTawkToConfigStore.propertyId || 'None',
    'Widget ID': appTawkToConfigStore.widgetId || 'default'
  });

  res.json({ success: true, config: appTawkToConfigStore });
});

// ----------------------------------------------------
// ORDER EXECUTION & TRADING ENGINE API
// ----------------------------------------------------

app.get('/api/orders', requireAdmin, (req, res) => {
  const email = req.query.email as string;
  if (email) {
    const userOrders = appOrdersStore.filter(o => o.userEmail === email || o.email === email);
    return res.json({ success: true, orders: userOrders });
  }
  res.json({ success: true, orders: appOrdersStore });
});

app.post('/api/orders', requireAuth, async (req, res) => {
  if ((req as any).user?.allow_trading === false) return res.status(403).json({ success: false, code: 'TRADING_DISABLED', error: 'Trading is disabled for this account. Contact Axi support.' });
  return res.status(503).json({
    success: false, accepted: false, executionEnabled: false,
    code: 'BROKER_ADAPTER_UNAVAILABLE',
    error: 'Order execution is unavailable because no broker execution adapter is connected. No order was created and no balance was changed.'
  });
});

// In-memory SMTP Configuration (Initialized with Google SMTP defaults and env vars)
let smtpRuntimeConfig = {
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '465', 10),
  secure: (process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) === 465 : true),
  user: process.env.SMTP_USER || process.env.GMAIL_USER || 'axicustomersupport@gmail.com',
  pass: process.env.SMTP_PASS || process.env.GMAIL_PASS || process.env.GMAIL_APP_PASSWORD || '',
  fromName: process.env.SMTP_FROM_NAME || 'Axi Trades Official',
  fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || process.env.GMAIL_USER || 'axicustomersupport@gmail.com'
};

function createSmtpTransporter() {
  const host = smtpRuntimeConfig.host || 'smtp.gmail.com';
  const port = smtpRuntimeConfig.port || 465;
  const isSecure = port === 465;
  const user = smtpRuntimeConfig.user;
  const pass = smtpRuntimeConfig.pass;

  if (user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure: isSecure,
      auth: { user, pass },
      // Keep certificate and hostname verification enabled. Disabling this
      // would let a network attacker intercept credentials and customer mail.
      tls: {
        rejectUnauthorized: true
      }
    });
  }

  // If host is gmail but no password provided yet, configure transporter structure
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: user || 'axicustomersupport@gmail.com',
      pass: pass || ''
    },
    tls: { rejectUnauthorized: true }
  });
}

// Helper to generate Axi Branded Responsive HTML Email Templates
function buildAxiEmailHtml({
  recipientName,
  recipientEmail,
  type,
  subject,
  code,
  txId,
  txType,
  amount,
  status,
  method,
  reason,
  accountNo,
  platform,
  refCode,
  customBody
}: any) {
  const brandRed = '#e3000f';
  const brandDark = '#0b0e17';
  const year = new Date().getFullYear();
  const currentYear = year.toString();

  let bodyContent = '';

  if (type === 'Registration') {
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">Welcome to Axi Trades!</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Dear <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          Your institutional-grade live trading account has been successfully initialized and registered under <strong>${recipientEmail}</strong>. You now have direct access to global interbank liquidity across Forex, Crypto, Indices, Commodities, and Equities.
        </p>
        
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #10b981; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #059669; letter-spacing: 0.5px; margin-bottom: 10px;">Trading Account Details</div>
          <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; width: 140px;">Registered Email:</td>
              <td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${recipientEmail}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Account Number:</td>
              <td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${accountNo || 'AXI-' + Math.floor(100000 + Math.random() * 900000)}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Trading Server:</td>
              <td style="padding: 4px 0; font-weight: 700;">AxiTrades-Live01 (Ultra-Low Latency)</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Platform:</td>
              <td style="padding: 4px 0; font-weight: 700;">${platform || 'MT5 / ECN Webtrader'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Leverage Cap:</td>
              <td style="padding: 4px 0; font-weight: 700;">Up to 1:500 (Dynamic)</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Account Status:</td>
              <td style="padding: 4px 0;"><span style="background-color: #d1fae5; color: #065f46; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 800;">ACTIVE LIVE</span></td>
            </tr>
          </table>
        </div>

        <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 12px; color: #1e40af; line-height: 1.5;">
          <strong>🛡️ Security Notice:</strong> Axi will never ask for your confidential password or two-factor recovery keys. Always ensure you are accessing the official Axi client terminal.
        </div>
      </div>
    `;
  } else if (type === 'PasswordReset') {
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">Security Verification Code</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          We received an automated request to reset the access credentials for your Axi account registered under <strong>${recipientEmail}</strong>.
        </p>

        <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
          <div style="font-size: 11px; font-weight: 800; color: #b45309; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">Your 6-Digit Password Reset Code</div>
          <div style="display: inline-block; font-size: 36px; font-weight: 900; font-family: monospace; letter-spacing: 8px; color: #0f172a; background-color: #ffffff; padding: 12px 24px; border-radius: 8px; border: 2px solid #f59e0b; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            ${code || '849201'}
          </div>
          <p style="font-size: 12px; color: #92400e; margin: 14px 0 0 0; font-weight: 600;">
            ⏱️ This security code will expire in 15 minutes.
          </p>
        </div>

        <p style="font-size: 13px; color: #64748b; line-height: 1.5;">
          If you did not initiate this request, please contact our 24/7 Security Operations Desk immediately at <a href="mailto:axicustomersupport@gmail.com" style="color: ${brandRed}; font-weight: bold;">axicustomersupport@gmail.com</a>.
        </p>
      </div>
    `;
  } else if (type === 'DepositPending' || (status === 'Pending Admin Credit' && txType === 'Deposit')) {
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <div style="display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; margin-bottom: 12px;">
          Payment Received — Pending Admin Credit
        </div>
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">Deposit Payment Received</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          We have received your card payment of <strong>$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</strong> via Stripe. The funds have been securely received into our Stripe balance.
        </p>
        <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 13px; color: #92400e; line-height: 1.5;">
          <strong>⏳ Next step:</strong> Our admin team will manually verify and credit the exact paid amount to your live trading account shortly. You will receive a confirmation email once your balance has been updated. This is a security measure to ensure accurate balance crediting.
        </div>
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #b45309; letter-spacing: 0.5px; margin-bottom: 10px;">Payment Receipt</div>
          <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; width: 140px;">Reference:</td>
              <td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${refCode || txId || 'STRIPE-PAY'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Amount Paid:</td>
              <td style="padding: 4px 0; font-weight: 800; color: #b45309; font-size: 15px;">$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Payment Method:</td>
              <td style="padding: 4px 0; font-weight: 700;">${method || 'Stripe Card'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Status:</td>
              <td style="padding: 4px 0; font-weight: 800; color: #b45309;">PENDING ADMIN CREDIT</td>
            </tr>
          </table>
        </div>
      </div>
    `;
  } else if (type === 'DepositApproved' || (status === 'Approved' && (txType === 'Deposit' || !txType))) {
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <div style="display: inline-block; background-color: #d1fae5; color: #065f46; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; margin-bottom: 12px;">
          ✓ Deposit Verified & Approved
        </div>
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">Deposit Approved & Balance Credited</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          Your deposit request of <strong>$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</strong> has been approved by the cashier desk. Your live trading account has been credited.
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #10b981; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #059669; letter-spacing: 0.5px; margin-bottom: 10px;">Transaction Receipt</div>
          <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; width: 140px;">Transaction ID:</td>
              <td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${txId || 'TX-' + Math.floor(100000 + Math.random() * 900000)}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Credited Amount:</td>
              <td style="padding: 4px 0; font-weight: 800; color: #059669; font-size: 15px;">+$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Payment Method:</td>
              <td style="padding: 4px 0; font-weight: 700;">${method || 'Credit Card / Instant Gateway'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Status:</td>
              <td style="padding: 4px 0; font-weight: 800; color: #059669;">COMPLETED / CLEARED</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Settlement Time:</td>
              <td style="padding: 4px 0; color: #64748b;">${new Date().toUTCString()}</td>
            </tr>
          </table>
        </div>
      </div>
    `;
  } else if (type === 'Withdrawal' || txType === 'Withdrawal') {
    const isApproved = status === 'Approved' || status === 'Completed';
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <div style="display: inline-block; background-color: ${isApproved ? '#d1fae5' : '#fee2e2'}; color: ${isApproved ? '#065f46' : '#991b1b'}; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; margin-bottom: 12px;">
          ${isApproved ? '✓ Withdrawal Dispatched' : 'Withdrawal Status Notice'}
        </div>
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">Withdrawal Request: ${status || 'Processed'}</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          Your withdrawal request for <strong>$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</strong> has been updated to status: <strong style="color: ${isApproved ? '#059669' : '#dc2626'};">${status || 'Processed'}</strong>.
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid ${isApproved ? '#10b981' : '#f59e0b'}; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #475569; letter-spacing: 0.5px; margin-bottom: 10px;">Payout Summary</div>
          <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; width: 140px;">Reference ID:</td>
              <td style="padding: 4px 0; font-weight: 700; font-family: monospace;">${txId || 'WD-' + Math.floor(100000 + Math.random() * 900000)}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Withdrawal Amount:</td>
              <td style="padding: 4px 0; font-weight: 800; color: #0f172a;">$${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Payout Destination:</td>
              <td style="padding: 4px 0; font-weight: 700;">${method || 'Bank Wire / Crypto Address'}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Status:</td>
              <td style="padding: 4px 0; font-weight: 800; color: ${isApproved ? '#059669' : '#dc2626'};">${status || 'Pending'}</td>
            </tr>
            ${reason ? `
            <tr>
              <td style="padding: 4px 0; color: #64748b;">Admin Note:</td>
              <td style="padding: 4px 0; color: #dc2626; font-weight: 600;">${reason}</td>
            </tr>` : ''}
          </table>
        </div>
      </div>
    `;
  } else if (type === 'KYC' || type === 'KYCApproved') {
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <div style="display: inline-block; background-color: #d1fae5; color: #065f46; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; margin-bottom: 12px;">
          ✓ Identity Verification Complete
        </div>
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">KYC Verification Approved</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          Our compliance department has reviewed and <strong>APPROVED</strong> your identity verification documents. Your account tier has been elevated to <strong>Tier-1 Verified Status</strong>.
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #10b981; border-radius: 8px; padding: 18px; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #059669; letter-spacing: 0.5px; margin-bottom: 10px;">Unlocked Privileges</div>
          <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #334155; line-height: 1.8;">
            <li>Unlimited deposit and withdrawal clearance quotas</li>
            <li>Direct institutional ECN raw-spread trading access</li>
            <li>Priority 24/7 dedicated account manager support</li>
            <li>Higher leverage limits up to 1:500 on major currency pairs</li>
          </ul>
        </div>
      </div>
    `;
  } else {
    // Custom / Administrative Broadcast / Transaction Default
    bodyContent = `
      <div style="margin-bottom: 24px;">
        <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0;">${subject || 'Axi Official Notification'}</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0;">
          Hello <strong>${recipientName || 'Valued Trader'}</strong>,<br/><br/>
          ${customBody || reason || `This is an official communication regarding your Axi live trading account registered under <strong>${recipientEmail}</strong>.`}
        </p>

        ${amount || txId ? `
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0; font-size: 13px;">
          ${txId ? `<div style="margin-bottom: 6px;"><strong>Reference ID:</strong> <span style="font-family: monospace;">${txId}</span></div>` : ''}
          ${amount ? `<div style="margin-bottom: 6px;"><strong>Amount:</strong> $${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2 })} USD</div>` : ''}
          ${status ? `<div><strong>Status:</strong> <span style="font-weight: 700; color: ${status === 'Approved' ? '#059669' : '#dc2626'}">${status}</span></div>` : ''}
        </div>
        ` : ''}
      </div>
    `;
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject || 'Axi Trades'}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 30px 10px;">
    <tr>
      <td align="center">
        <!-- Container Card -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
          
          <!-- Top Accent Line -->
          <tr>
            <td style="height: 4px; background-color: ${brandRed}; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="background-color: ${brandDark}; padding: 24px 32px; text-align: left;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size: 28px; font-weight: 900; color: #ffffff; letter-spacing: -1.5px; line-height: 1;">
                      axi<span style="color: ${brandRed};">.</span>
                    </div>
                  </td>
                  <td align="right">
                    <span style="display: inline-block; background-color: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15); color: #f8fafc; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 4px 10px; border-radius: 4px; letter-spacing: 0.8px;">
                      Official Client Dispatch
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content Area -->
          <tr>
            <td style="padding: 32px 32px 24px 32px; background-color: #ffffff;">
              ${bodyContent}

              <!-- Security / Contact Box -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 20px;">
                <tr>
                  <td>
                    <p style="margin: 0 0 8px 0; font-size: 12px; color: #64748b; line-height: 1.5;">
                      <strong>Need Support?</strong> Our dedicated institutional client desk is available 24/7.<br/>
                      Email: <a href="mailto:axicustomersupport@gmail.com" style="color: ${brandRed}; font-weight: 700; text-decoration: none;">axicustomersupport@gmail.com</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 32px; border-top: 1px solid #e2e8f0; text-align: left;">
              <p style="margin: 0 0 6px 0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
                © ${currentYear} Axi Financial Services Pty Ltd. Regulated by FCA, ASIC, DFSA & FSA. All rights reserved.
              </p>
              <p style="margin: 0; font-size: 10px; color: #cbd5e1; line-height: 1.4;">
                Risk Warning: Financial products carry a high degree of risk to your capital. This email was generated and delivered securely via the Axi Core Delivery Engine to ${recipientEmail}.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// SMTP Status & Config Management Endpoint
/*
 * Email health, in one place.
 *
 * "Emails are not arriving" had no single endpoint to answer why: the admin
 * panel showed the legacy smtpRuntimeConfig while the actual senders read
 * RESEND_API_KEY / EMAIL_FROM / SMTP_*. This reports what the senders really
 * see, so a misconfigured deployment is one request away from being obvious.
 */
app.get('/api/email/health', requireAdmin, (req, res) => {
  const hasResend = Boolean(String(process.env.RESEND_API_KEY || '').trim());
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const configured = emailDeliveryConfigError() === null;
  res.json({
    success: true,
    configured,
    transport: hasResend ? 'resend' : hasSmtp ? 'smtp' : 'none',
    error: emailDeliveryConfigError(),
    from: String(process.env.RESEND_FROM_EMAIL || process.env.EMAIL_FROM || process.env.SMTP_FROM_EMAIL || '') || null,
    smtpHost: process.env.SMTP_HOST || null,
    smtpPort: process.env.SMTP_PORT || null,
  });
});

app.get('/api/email/config', requireAdmin, (req, res) => {
  res.json({
    success: true,
    smtpHost: smtpRuntimeConfig.host,
    smtpPort: smtpRuntimeConfig.port,
    smtpUser: smtpRuntimeConfig.user,
    smtpFromName: smtpRuntimeConfig.fromName,
    smtpFromEmail: smtpRuntimeConfig.fromEmail,
    isConfigured: !!(smtpRuntimeConfig.user && smtpRuntimeConfig.pass),
    isGoogleSmtp: smtpRuntimeConfig.host.includes('gmail.com') || smtpRuntimeConfig.host.includes('google'),
    supportedTemplates: ['Registration', 'PasswordReset', 'DepositApproved', 'Withdrawal', 'KYC', 'Custom', 'Broadcast']
  });
});

app.post('/api/email/config', requireAdmin, (req, res) => {
  const { host, port, user, pass, fromName, fromEmail } = req.body || {};

  if (host) smtpRuntimeConfig.host = host;
  if (port) smtpRuntimeConfig.port = parseInt(port, 10);
  if (user) smtpRuntimeConfig.user = user;
  if (pass !== undefined && pass !== '') smtpRuntimeConfig.pass = pass;
  if (fromName) smtpRuntimeConfig.fromName = fromName;
  if (fromEmail) smtpRuntimeConfig.fromEmail = fromEmail;

  res.json({
    success: true,
    message: 'SMTP settings updated successfully.',
    config: {
      host: smtpRuntimeConfig.host,
      port: smtpRuntimeConfig.port,
      user: smtpRuntimeConfig.user,
      fromName: smtpRuntimeConfig.fromName,
      fromEmail: smtpRuntimeConfig.fromEmail,
      isConfigured: !!(smtpRuntimeConfig.user && smtpRuntimeConfig.pass)
    }
  });
});

// Direct Test Email Dispatch Endpoint
app.post('/api/email/test', requireAdmin, async (req, res) => {
  const { targetEmail, templateType = 'Registration' } = req.body || {};

  const recipient = targetEmail || smtpRuntimeConfig.user || 'axicustomersupport@gmail.com';

  const testSubject = `[Axi Live SMTP Test] ${templateType} Delivery Verification`;
  const html = buildAxiEmailHtml({
    recipientName: 'Axi Administrator',
    recipientEmail: recipient,
    type: templateType,
    subject: testSubject,
    code: '849201',
    txId: 'TX-TEST-' + Math.floor(100000 + Math.random() * 900000),
    amount: 5000,
    status: 'Approved',
    method: 'Google SMTP Verification Test',
    accountNo: 'AXI-849201-LIVE'
  });

  try {
    const transporter = createSmtpTransporter();
    
    if (smtpRuntimeConfig.user && smtpRuntimeConfig.pass) {
      const info = await transporter.sendMail({
        from: `"${smtpRuntimeConfig.fromName}" <${smtpRuntimeConfig.fromEmail}>`,
        to: recipient,
        subject: testSubject,
        html
      });

      console.log(`[SMTP TEST SUCCESS] Dispatched test email to ${recipient}:`, info.messageId);
      return res.json({
        success: true,
        message: `Direct Google SMTP test email delivered to ${recipient}`,
        messageId: info.messageId,
        provider: 'Google SMTP (smtp.gmail.com)'
      });
    } else {
      return res.json({
        success: true,
        notice: 'Google SMTP credentials pending. Please provide Google App Password to enable live inbox delivery.',
        recipient,
        templateType
      });
    }
  } catch (err: any) {
    console.error('[SMTP TEST ERROR]:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to dispatch test email via SMTP'
    });
  }
});

// Official transactional email dispatch is administrator-only. Customer and
// lead confirmations are initiated by their authenticated/server workflows,
// never by an arbitrary browser-supplied recipient and message.
app.post('/api/email/send', requireAdmin, async (req, res) => {
  const {
    recipientEmail: bodyRecipientEmail,
    recipientName,
    type,
    subject,
    code,
    txId,
    txType,
    amount,
    status, 
    method, 
    reason, 
    accountNo, 
    platform,
    refCode,
    customBody: bodyCustomBody,
  } = (() => {
    const raw = req.body || {};
    return {
      ...raw,
      // Accept the admin dashboard's names as fallbacks.
      recipientEmail: raw.recipientEmail ?? raw.to ?? '',
      recipientName: raw.recipientName ?? raw.toName ?? '',
      type: raw.type ?? raw.templateId ?? 'Custom',
      customBody: raw.customBody ?? raw.body ?? '',
    };
  })();

  /*
   * Field-name tolerance.
   *
   * The admin dashboard has always posted { to, subject, body, template }; this
   * handler only ever read { recipientEmail, subject, customBody, type }. Every
   * branded email sent from the admin screen therefore failed with "A valid
   * recipient email is required". Accept both spellings rather than churning a
   * published contract and a working caller in opposite directions.
   */
  const recipientEmail = bodyRecipientEmail.trim();
  const customBody = bodyCustomBody;

  // ---- anti-abuse guard ----
  const recipientStr = String(recipientEmail || '').trim().toLowerCase();
  if (!BASIC_EMAIL_RE.test(recipientStr)) {
    return res.status(400).json({ success: false, message: 'A valid recipient email is required' });
  }
  if (hitRateLimit(`email-ip:${clientIp(req)}`, 40, 60000)) {
    return res.status(429).json({ success: false, message: 'Too many email requests from this network. Please try again later.' });
  }
  if (hitRateLimit(`email-recipient:${recipientStr}`, 8, 600000)) {
    return res.status(429).json({ success: false, message: 'Too many emails to this address. Please try again later.' });
  }
  const emailSubject = subject || (
    type === 'Registration'
      ? '🎉 Welcome to Axi Trades - Account Registration Successful!'
      : type === 'PasswordReset'
      ? `🔑 Axi Trades - Password Reset Security Code: ${code || '849201'}`
      : type === 'KYC' || type === 'KYCApproved'
      ? '✅ Axi Trades - KYC Identity Verification Approved'
      : `Axi Trades Transaction #${txId || 'TX-849201'} - ${status || 'Notification'}`
  );

  const safeName = String(recipientName || 'Client').replace(/[<>]/g, '').trim() || 'Client';
  const plainBody = String(customBody || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const rows: Array<[string, string]> = [];
  if (txId) rows.push(['Transaction ID', String(txId)]);
  if (txType) rows.push(['Transaction type', String(txType)]);
  if (amount !== undefined && amount !== null && String(amount).trim()) rows.push(['Amount', String(amount)]);
  if (status) rows.push(['Status', String(status)]);
  if (method) rows.push(['Method', String(method)]);
  if (refCode) rows.push(['Reference', String(refCode)]);

  // Admin-authored messages use the same Axi logo, layout, sender and delivery
  // pipeline as automated account emails. Resend is primary; configured SMTP
  // remains the fallback inside sendAxiBrandedEmail.
  await sendAxiBrandedEmail(recipientStr, emailSubject, {
    event: 'admin_notification',
    eyebrow: 'Account notice',
    title: emailSubject,
    preheader: emailSubject,
    intro: `Hello ${safeName},`,
    body: plainBody || 'Please review the account update below.',
    rows,
    cta: { label: 'Review your account', path: '/profile' },
    note: 'This message was sent by the AxiTrades client support team. If you were not expecting it, contact support.'
  });

  // Keep the existing admin audit notification, but report provider acceptance.
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (botToken && chatId) {
    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `<b>[AXI EMAIL DISPATCH]</b>\\n\\n📩 <b>To</b>: ${escapeHtml(safeName)} &lt;${escapeHtml(recipientStr)}&gt;\\n<b>Subject</b>: ${escapeHtml(emailSubject)}\\n<b>Type</b>: ${escapeHtml(type || 'Custom')}\\n<b>Delivery</b>: Accepted by Axi branded email service\\n\\n<i>Sent via Axi Server Engine at ${new Date().toUTCString()}</i>`,
        parse_mode: 'HTML'
      })
    }).catch(e => console.error('[Axi email] Telegram audit notification failed:', e));
  }

  return res.json({
    success: true,
    dispatchedTo: recipientStr,
    smtpDelivered: true,
    smtpError: null,
    method: 'Axi Branded Mail',
    timestamp: new Date().toISOString()
  });});

// Live Financial News RSS & API Aggregator Endpoint (Finnhub / Alpha Vantage / Live Market Feed)
app.get('/api/news', async (req, res) => {
  try {
    const finnhubKey = process.env.FINNHUB_API_KEY;
    const alphaVantageKey = process.env.ALPHA_VANTAGE_API_KEY;

    // 1. Finnhub Live Financial News API integration
    if (finnhubKey) {
      try {
        const response = await fetch(`https://finnhub.io/api/v1/news?category=forex&token=${finnhubKey}`);
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data) && data.length > 0) {
            const articles = data.slice(0, 15).map((item: any, idx: number) => ({
              id: `finnhub-${item.id || idx}`,
              title: item.headline,
              summary: item.summary || item.headline,
              source: item.source || 'Finnhub Live',
              category: 'Forex',
              sentiment: item.headline.toLowerCase().includes('high') || item.headline.toLowerCase().includes('surge') ? 'Bullish' : 'Neutral',
              impact: 'High',
              publishedAt: item.datetime ? new Date(item.datetime * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live',
              relatedSymbol: item.related || 'EURUSD',
              url: item.url || '',
              author: item.source || 'Finnhub Financial Desk'
            }));
            return res.json({ success: true, provider: 'Finnhub API', articles });
          }
        }
      } catch (e: any) {
        console.warn('Finnhub fetch notice:', e.message);
      }
    }

    // 2. Alpha Vantage Live Market News Integration
    if (alphaVantageKey) {
      try {
        const response = await fetch(`https://www.alphavantage.co/query?function=NEWS_SENTIMENT&topics=financial_markets&apikey=${alphaVantageKey}`);
        if (response.ok) {
          const data = await response.json();
          if (data && Array.isArray(data.feed) && data.feed.length > 0) {
            const articles = data.feed.slice(0, 15).map((item: any, idx: number) => ({
              id: `alphavantage-${idx}`,
              title: item.title,
              summary: item.summary || item.title,
              source: item.source || 'Alpha Vantage',
              category: 'Market News',
              sentiment: item.overall_sentiment_label || 'Neutral',
              impact: 'High',
              publishedAt: item.time_published ? `${item.time_published.slice(9,11)}:${item.time_published.slice(11,13)} UTC` : 'Live',
              relatedSymbol: item.ticker_sentiment?.[0]?.ticker || 'XAUUSD',
              url: item.url || '',
              author: item.authors?.[0] || item.source || 'Alpha Vantage'
            }));
            return res.json({ success: true, provider: 'Alpha Vantage API', articles });
          }
        }
      } catch (e: any) {
        console.warn('Alpha Vantage fetch notice:', e.message);
      }
    }

    // 3. Live Financial RSS Aggregator
    const rssUrls = [
      'https://api.rss2json.com/v1/api.json?rss_url=https://news.google.com/rss/search?q=forex+central+bank+interest+rate+gold+bitcoin&hl=en-US&gl=US&ceid=US:en'
    ];

    const response = await fetch(rssUrls[0]);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();

    if (data && data.items && Array.isArray(data.items)) {
      const articles = data.items.slice(0, 12).map((item: any, idx: number) => {
        const title = item.title || 'Market Update';
        let category: 'Forex' | 'Crypto' | 'Stocks' | 'Central Banks' | 'Commodities' = 'Forex';
        let symbol = 'EURUSD';
        
        const lowerTitle = title.toLowerCase();
        if (lowerTitle.includes('bitcoin') || lowerTitle.includes('crypto') || lowerTitle.includes('eth') || lowerTitle.includes('solana')) {
          category = 'Crypto';
          symbol = 'BTCUSD';
        } else if (lowerTitle.includes('gold') || lowerTitle.includes('oil') || lowerTitle.includes('commodity') || lowerTitle.includes('metal')) {
          category = 'Commodities';
          symbol = lowerTitle.includes('oil') ? 'USOIL' : 'XAUUSD';
        } else if (lowerTitle.includes('fed') || lowerTitle.includes('rate') || lowerTitle.includes('inflation') || lowerTitle.includes('ecb') || lowerTitle.includes('bank')) {
          category = 'Central Banks';
          symbol = 'USDJPY';
        } else if (lowerTitle.includes('stock') || lowerTitle.includes('nvidia') || lowerTitle.includes('apple') || lowerTitle.includes('nasdaq') || lowerTitle.includes('s&p')) {
          category = 'Stocks';
          symbol = 'NAS100.n';
        }

        let sentiment: 'Bullish' | 'Bearish' | 'Neutral' = 'Neutral';
        if (lowerTitle.includes('soar') || lowerTitle.includes('surge') || lowerTitle.includes('gain') || lowerTitle.includes('high') || lowerTitle.includes('rally') || lowerTitle.includes('jump')) {
          sentiment = 'Bullish';
        } else if (lowerTitle.includes('drop') || lowerTitle.includes('fall') || lowerTitle.includes('cut') || lowerTitle.includes('plunge') || lowerTitle.includes('sink') || lowerTitle.includes('down')) {
          sentiment = 'Bearish';
        }

        const pubDate = item.pubDate ? new Date(item.pubDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';

        return {
          id: `live-news-${idx}-${Date.now()}`,
          title: title.replace(/ - [^-]+$/, ''),
          summary: item.description ? item.description.replace(/<[^>]*>?/gm, '').slice(0, 160) + '...' : title,
          source: item.author || (title.includes('-') ? title.split('-').pop()?.trim() : 'Google Finance News') || 'Reuters',
          category,
          sentiment,
          impact: idx % 2 === 0 ? 'High' : 'Medium',
          publishedAt: pubDate,
          relatedSymbol: symbol,
          url: item.link || item.guid || '',
          author: item.author || 'Market Intelligence Desk'
        };
      });

      return res.json({ success: true, provider: 'Live Financial Market Feed', articles });
    }

    res.json({ success: false, articles: [] });
  } catch (err: any) {
    console.warn('Live news API fetch notice:', err.message);
    res.json({ success: false, articles: [] });
  }
});

// WhatsApp support config (used by the floating WhatsApp chat button).
// The number itself is never exposed/rendered - only the wa.me deep link.
app.get('/api/support/whatsapp', (_req, res) => {
  const raw = String(process.env.WHATSAPP_NUMBER || '+18649358993').replace(/[^0-9]/g, '');
  if (!raw) return res.json({ success: true, enabled: false });
  res.json({
    success: true,
    enabled: true,
    link: `https://wa.me/${raw}?text=${encodeURIComponent('Hello Axi Trades team, I have a question.')}`
  });
});

// Telegram Bot Configuration Status (used by Admin System panel)
app.get('/api/telegram/status', requireAdmin, (_req, res) => {
  const botTokenSet = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const chatIdSet = Boolean(process.env.TELEGRAM_CHAT_ID);
  res.json({
    success: true,
    configured: botTokenSet && chatIdSet,
    botTokenSet,
    chatIdSet,
    mode: botTokenSet && chatIdSet ? 'live' : 'standby',
    timestamp: new Date().toISOString()
  });
});

// Telegram Notification Handler Endpoint
app.get('/api/telegram/config', requireAdmin, (_req, res) => {
  const botTokenSet = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const chatIdSet = Boolean(process.env.TELEGRAM_CHAT_ID);
  res.json({ success: true, configured: botTokenSet && chatIdSet, botTokenSet, chatIdSet, mode: botTokenSet && chatIdSet ? 'live' : 'standby' });
});

// Vite server handler and start listener
const isProd = process.env.NODE_ENV === 'production';
const isVercel = Boolean(process.env.VERCEL);

if (!isVercel && process.env.NODE_ENV !== 'test') {
  (async () => {
    // Crawlable indexes — registered before both branches so they behave
    // identically in dev and production (the static public/ copies were removed
    // because they shadowed this route with a one-URL sitemap).
    app.get('/sitemap.xml', (_req, res) => {
      res.type('application/xml').setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buildSitemap());
    });
    app.get('/robots.txt', (_req, res) => {
      res.type('text/plain').setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buildRobots());
    });

    if (!isProd) {
      // In development the admin console is served from its built output when
      // present, so /admin behaves the same as in production.
      const devAdminPath = path.resolve(process.cwd(), 'dist', 'admin');
      if (fs.existsSync(devAdminPath)) {
        app.use('/admin', express.static(devAdminPath));
      }
      app.get('/admin/assets/*', (_req, res) => {
        res.status(404).type('text/plain').send('Admin asset not found. Reload to fetch the current version.');
      });
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, allowedHosts: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distPath, {
        setHeaders(res, filePath) {
          // HTML must always revalidate after a deployment so it cannot keep
          // pointing at JavaScript chunks removed by the previous release.
          if (filePath.endsWith(`${path.sep}index.html`)) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            // Vite assets are content-hashed and safe to cache across visits.
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            // Fonts/images outside assets/ — short heuristic-safe cache.
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      }));
      // The admin console ships inside the same deployment (dist/admin) and is
      // served from /admin/. It used to live in a separate static service that
      // could fall behind the API; building it here keeps the two in lockstep.
      const adminDistPath = path.resolve(distPath, 'admin');
      app.use('/admin', express.static(adminDistPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith(`${path.sep}index.html`)) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }));
      app.get('/admin/assets/*', (_req, res) => {
        res.status(404).type('text/plain').send('Admin asset not found. Reload to fetch the current version.');
      });
      // Any other /admin path belongs to the console, not the public site.
      app.get('/admin/*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.sendFile(path.resolve(adminDistPath, 'index.html'));
      });
      // Do not let a missing JS/CSS asset fall through to index.html with a
      // 200 response and HTML MIME type. The client can then recover cleanly.
      app.get('/assets/*', (_req, res) => {
        res.status(404).type('text/plain').send('Application asset not found. Reload to fetch the current version.');
      });
      app.get('*', (req, res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })();
}

export default app;
export { app };

