/**
 * Pure helpers shared by the Stripe webhook, verify-deposit and payment-intent
 * routes. Kept dependency-free so the rules that decide *which* funding record
 * a Stripe payment maps to, and *who* is allowed to claim it, can be unit
 * tested without booting the Express app.
 */

/** Fallback limits when the catalogue entry cannot be parsed. Mirrors the
 *  card row in src/data/paymentCatalog.ts ("USD 5" .. "USD 100,000"). */
export const STRIPE_MIN_DEPOSIT_USD = 5;
export const STRIPE_MAX_DEPOSIT_USD = 100000;

/** "USD 100,000" -> 100000. Returns null when no number can be read. */
export function parseCatalogUsdLimit(text: string | undefined | null): number | null {
  const match = String(text || '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export interface AmountValidation {
  ok: boolean;
  amount: number;
  cents: number;
  error?: string;
}

/**
 * Validates a client-supplied card deposit amount against the platform limits
 * and returns the exact integer cent value that will be sent to Stripe, so the
 * charged amount and the recorded amount can never disagree.
 */
export function validateStripeDepositAmount(
  raw: unknown,
  limits: { minUsd?: number; maxUsd?: number } = {}
): AmountValidation {
  const min = Number.isFinite(limits.minUsd) && (limits.minUsd as number) > 0 ? (limits.minUsd as number) : STRIPE_MIN_DEPOSIT_USD;
  const max = Number.isFinite(limits.maxUsd) && (limits.maxUsd as number) >= min ? (limits.maxUsd as number) : STRIPE_MAX_DEPOSIT_USD;
  const amount = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''));
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, amount: 0, cents: 0, error: 'Invalid deposit amount' };
  const cents = Math.round(amount * 100);
  if (cents < Math.round(min * 100)) return { ok: false, amount: 0, cents: 0, error: `The minimum card deposit is $${min.toFixed(2)} USD.` };
  if (cents > Math.round(max * 100)) return { ok: false, amount: 0, cents: 0, error: `The maximum card deposit is $${max.toLocaleString('en-US')} USD.` };
  return { ok: true, amount: cents / 100, cents };
}

/**
 * Card deposits are recorded in USD only.
 *
 * The funding queue stores a USD amount, so a charge in another currency would
 * otherwise be credited at its raw numeric value (a ¥10,000 charge recorded as
 * $10,000). Anything that is not a USD payment is refused for automatic
 * recording and surfaced to the admin for manual handling instead.
 */
export function isSupportedStripeCurrency(currency: unknown): boolean {
  return String(currency || '').trim().toLowerCase() === 'usd';
}

/** The USD amount for a Stripe minor-unit amount. USD uses two decimals. */
export function stripeAmountToUsd(amountMinor: unknown): number {
  const cents = Number(amountMinor || 0);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.round(cents) / 100;
}

/**
 * The single canonical reference for a Stripe payment.
 *
 * Card Checkout sessions and their underlying PaymentIntent both fire webhooks.
 * Keying the funding record on the PaymentIntent (when one exists) means the
 * two events resolve to the same `STRIPE-PI-…` row, and the database
 * `ON CONFLICT (id) DO NOTHING` insert collapses them into one credit.
 */
export function canonicalStripeRef(paymentIntentId?: unknown, sessionId?: unknown): string | null {
  // A PaymentIntent is normally an id string in webhook payloads, but an
  // expanded object (`{ id: 'pi_...' }`) must not be stringified into garbage.
  const extract = (value: unknown): string => {
    if (typeof value === 'string') return value.trim();
    if (value && typeof value === 'object' && typeof (value as any).id === 'string') return String((value as any).id).trim();
    return '';
  };
  const pi = extract(paymentIntentId);
  if (pi) return `STRIPE-PI-${pi.slice(-8).toUpperCase()}`;
  const cs = extract(sessionId);
  if (cs) return `STRIPE-CS-${cs.slice(-8).toUpperCase()}`;
  return null;
}

/**
 * True when a Stripe payment (by its `metadata.userId`) belongs to the signed-in
 * account. `metadata.userId` is always written by our create-session /
 * create-payment-intent routes as the Axi user id; a legacy record may store
 * the email, so both are accepted. A payment with no owner recorded is never
 * claimable through the user-facing routes — the webhook still queues it for
 * the administrator.
 */
export function stripePaymentBelongsToUser(
  metadataUserId: unknown,
  userId: string | undefined | null,
  userEmail?: string | null
): boolean {
  const owner = String(metadataUserId || '').trim().toLowerCase();
  if (!owner) return false;
  const uid = String(userId || '').trim().toLowerCase();
  const email = String(userEmail || '').trim().toLowerCase();
  return Boolean((uid && owner === uid) || (email && owner === email));
}

/**
 * Whether a Stripe Checkout session should be treated as paid and queued for
 * admin review. Card payments complete with `payment_status: "paid"`; delayed
 * methods report `"unpaid"` on `checkout.session.completed` and are left for
 * the async success event / admin review instead of being recorded early.
 */
export function checkoutSessionIsPaid(session: { payment_status?: unknown } | null | undefined): boolean {
  const status = String(session?.payment_status || '').trim().toLowerCase();
  return status === 'paid';
}
