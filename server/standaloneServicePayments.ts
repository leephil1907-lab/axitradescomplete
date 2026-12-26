import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';
import { getPool } from './postgres';
import { sendAxiEmail } from '../emailService';

type AppLike = {
  get: (path: string, handler: (req: any, res: any) => any) => void;
  post: (path: string, ...handlers: any[]) => void;
};

function config() {
  const name = String(process.env.STRIPE_SERVICE_NAME || '').trim().slice(0, 100);
  const description = String(process.env.STRIPE_SERVICE_DESCRIPTION || '').trim().slice(0, 500);
  const min = Number(process.env.STRIPE_SERVICE_MIN_AMOUNT_USD || 10);
  const max = Number(process.env.STRIPE_SERVICE_MAX_AMOUNT_USD || 5000);
  const monthly = Number(process.env.STRIPE_SUBSCRIPTION_MONTHLY_USD || 0);
  const annual = Number(process.env.STRIPE_SUBSCRIPTION_ANNUAL_USD || 0);
  return {
    enabled: process.env.STRIPE_SERVICE_PAYMENTS_ENABLED === 'true',
    name, description, min, max, monthly, annual,
    ready: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && name && description
      && Number.isFinite(min) && Number.isFinite(max) && min >= 1 && max >= min && max <= 100000
      ),
  };
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char] as string));
}

function getStripe() {
  const secret = process.env.STRIPE_SECRET_KEY;
  return secret ? new Stripe(secret) : null;
}

async function ensureTable() {
  const db = getPool();
  if (!db) throw new Error('Service payment records require PostgreSQL.');
  await db.query(`
    CREATE TABLE IF NOT EXISTS axi_service_payment_orders (
      id TEXT PRIMARY KEY,
      service_name TEXT NOT NULL,
      service_description TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'usd',
      stripe_session_id TEXT UNIQUE,
      stripe_payment_intent_id TEXT,
      payment_type TEXT NOT NULL DEFAULT 'one_time',
      billing_interval TEXT,
      stripe_subscription_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE axi_service_payment_orders ADD COLUMN IF NOT EXISTS payment_type TEXT NOT NULL DEFAULT 'one_time';
    ALTER TABLE axi_service_payment_orders ADD COLUMN IF NOT EXISTS billing_interval TEXT;
    ALTER TABLE axi_service_payment_orders ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;
    CREATE INDEX IF NOT EXISTS axi_service_payment_orders_status_idx
      ON axi_service_payment_orders(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS axi_service_payment_events (
      event_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'usd',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  return db;
}

async function ensureFundingQueueTable(db: any) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS axi_funding_records(
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_email TEXT NOT NULL DEFAULT '',
      amount NUMERIC(20,8) NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      method TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Awaiting Admin Credit',
      external_reference TEXT,
      credited_by TEXT,
      credited_at TIMESTAMPTZ,
      proof_details JSONB NOT NULL DEFAULT '{}'::jsonb,
      chain_verification JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export function registerStandaloneServiceWebhook(app: AppLike, express: any) {
  app.post('/api/service-payments/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const stripe = getStripe();
    const signature = req.headers['stripe-signature'];
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!stripe || !secret || !signature) return res.status(503).send('Service payment webhook is not configured.');
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, signature, secret);
    } catch {
      return res.status(400).send('Invalid Stripe webhook signature.');
    }

    const isCheckoutPaid = event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded';
    const isSubscriptionRenewal = event.type === 'invoice.paid';
    if (!isCheckoutPaid && !isSubscriptionRenewal) return res.json({ received: true, ignored: true });

    try {
      const db = await ensureTable();
      let order: any = null;
      let paidPaymentIntent = '';
      if (isCheckoutPaid) {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.paymentPurpose !== 'standalone_service' || session.payment_status !== 'paid') {
          return res.json({ received: true, ignored: true });
        }
        const result = await db.query(
          `UPDATE axi_service_payment_orders
             SET status='paid', stripe_payment_intent_id=$2, paid_at=COALESCE(paid_at,NOW()), updated_at=NOW()
           WHERE id=$1 AND stripe_session_id=$3 AND status='pending'
               AND amount_minor=$4 AND lower(currency)=lower($5)
           RETURNING id, service_name, customer_email, amount_minor, currency, payment_type`,
          [String(session.metadata.serviceOrderId || ''), String(session.payment_intent || ''), session.id, Number(session.amount_total || 0), String(session.currency || 'usd')]
        );
        order = result.rows[0] || null;
        paidPaymentIntent = String(session.payment_intent || session.id);
      } else {
        const invoice = event.data.object as any;
        if (invoice.billing_reason !== 'subscription_cycle' || Number(invoice.amount_paid || 0) <= 0) {
          return res.json({ received: true, ignored: true });
        }
        const rawSubscription = invoice.subscription || invoice.parent?.subscription_details?.subscription;
        const subscriptionId = typeof rawSubscription === 'string' ? rawSubscription : String(rawSubscription?.id || '');
        if (!subscriptionId) return res.json({ received: true, ignored: true });
        const found = await db.query(
          `SELECT id, service_name, customer_email, currency
             FROM axi_service_payment_orders
            WHERE stripe_subscription_id=$1 AND payment_type='subscription'
            ORDER BY created_at DESC LIMIT 1`,
          [subscriptionId]
        );
        const subscriptionOrder = found.rows[0];
        if (!subscriptionOrder) return res.json({ received: true, ignored: true });
        const recorded = await db.query(
          `INSERT INTO axi_service_payment_events(event_id,order_id,event_type,amount_minor,currency)
           VALUES($1,$2,$3,$4,$5) ON CONFLICT(event_id) DO NOTHING RETURNING event_id`,
          [event.id, subscriptionOrder.id, event.type, Number(invoice.amount_paid), String(invoice.currency || subscriptionOrder.currency || 'usd')]
        );
        if (!recorded.rowCount) return res.json({ received: true, duplicate: true });
        order = {
          ...subscriptionOrder,
          amount_minor: Number(invoice.amount_paid),
          currency: String(invoice.currency || subscriptionOrder.currency || 'usd'),
          id: subscriptionOrder.id,
        };
      }

      if (order) {
        // One-time card payments (the Funds card method) queue a funding record
        // for MANUAL admin credit in Funding Review. This never credits a
        // balance itself: the record sits in 'Awaiting Admin Credit' until an
        // administrator approves it, exactly like a declared bank/crypto
        // transfer. Subscription payments are service fees, not deposits, and
        // never queue. Stripe holds the money either way; nothing here moves
        // money into any trading account.
        if (!isSubscriptionRenewal && String((order as any).payment_type || '') === 'one_time') {
          try {
            await ensureFundingQueueTable(db);
            const account = await db.query(
              `SELECT id FROM axi_users WHERE lower(email) = lower($1) LIMIT 1`,
              [String(order.customer_email || '')]
            );
            await db.query(
              `INSERT INTO axi_funding_records(id,user_id,user_email,amount,currency,method,status,external_reference,proof_details)
               VALUES($1,$2,$3,$4,'USD','Stripe Card Payment','Awaiting Admin Credit',$5,$6::jsonb)
               ON CONFLICT(id) DO NOTHING`,
              [
                `DEP-${order.id}`,
                account.rows[0]?.id || null,
                String(order.customer_email || '').toLowerCase(),
                Number(order.amount_minor || 0) / 100,
                paidPaymentIntent || null,
                JSON.stringify({
                  paymentMethodType: 'card',
                  source: 'stripe_standalone_receiver',
                  serviceOrderId: String(order.id),
                  transactionReference: paidPaymentIntent,
                  senderName: '',
                }),
              ]
            );
          } catch (error) {
            console.error('[Service payments] Funding queue record creation failed:', error);
          }
        }
        const token = process.env.TELEGRAM_BOT_TOKEN;
        const chat = process.env.TELEGRAM_CHAT_ID;
        const adminEmail = String(process.env.ADMIN_NOTIFICATION_EMAIL || process.env.ADMIN_EMAIL || String(process.env.ADMIN_EMAILS || '').split(',')[0] || '').trim();
        const renewal = isSubscriptionRenewal;
        const amountText = (Number(order.amount_minor) / 100).toFixed(2) + ' ' + String(order.currency).toUpperCase();
        if (adminEmail) {
          const emailBody = '<p><strong>Service:</strong> ' + escapeHtml(String(order.service_name)) + '</p>'
            + '<p><strong>Amount:</strong> ' + escapeHtml(amountText) + '</p>'
            + '<p><strong>Customer:</strong> ' + escapeHtml(String(order.customer_email)) + '</p>'
            + '<p><strong>Order:</strong> ' + escapeHtml(String(order.id)) + '</p>'
            + '<p>' + (renewal ? 'Recurring subscription payment' : 'Initial service payment') + ' confirmed in Stripe. No trading balance was changed.</p>'
            + (!renewal && String((order as any).payment_type || '') === 'one_time' ? '<p>A funding request has been queued in Funding Review for manual administrator credit.</p>' : '');
          await sendAxiEmail(adminEmail, renewal ? 'AxiTrades subscription payment received' : 'AxiTrades service payment received', 'Standalone service payment received', emailBody)
            .catch((error) => console.error('[Service payments] Email notification failed:', error));
        }
        if (token && chat) {
          const message = [
            'AXITRADES — STANDALONE SERVICE PAYMENT RECEIVED',
            `Service: ${order.service_name}`,
            `Amount: ${amountText}`,
            `Customer: ${order.customer_email}`,
            `Order: ${order.id}`,
            `Type: ${renewal ? 'Subscription renewal' : 'Initial payment'}`,
            'Status: Paid in Stripe.',
            ...(!renewal && String((order as any).payment_type || '') === 'one_time' ? ['Queued in Funding Review for manual admin credit.'] : []),
            'This event does not create or modify any trading account balance automatically.'
          ].join('\n');
          await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chat, text: message })
          }).catch((error) => console.error('[Service payments] Telegram notification failed:', error));
        }
      }
      return res.json({ received: true });
    } catch (error) {
      console.error('[Service payments] Webhook persistence failed:', error);
      return res.status(500).send('Service payment could not be recorded. Retry delivery.');
    }
  });
}

export function registerStandaloneServiceRoutes(app: AppLike) {
  app.get('/api/service-payments/config', (_req, res) => {
    const c = config();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      enabled: c.enabled && c.ready,
      minAmountUsd: c.min,
      maxAmountUsd: c.max,
      monthlyUsd: c.monthly > 0 ? c.monthly : null,
      annualUsd: c.annual > 0 ? c.annual : null,
    });
  });

  app.get('/service-payment', (req: any, res: any) => {
    const c = config();
    if (req.query?.payment === 'processing') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment submitted | AxiTrades</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#172033"><h1>Payment submitted</h1><p>Stripe is confirming the payment. AxiTrades will notify the administrator after confirmation.</p><p>This payment does not change any trading account or wallet balance.</p><a href="/dashboard">Return to AxiTrades</a></body></html>');
    }
    if (req.query?.payment === 'cancelled') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment cancelled | AxiTrades</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#172033"><h1>Payment cancelled</h1><p>No payment was completed.</p><a href="/dashboard">Return to AxiTrades</a></body></html>');
    }
    res.setHeader('Cache-Control', 'no-store');
    if (!c.enabled || !c.ready) {
      return res.status(503).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Card payments unavailable</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#172033"><h1>Card payments are temporarily unavailable</h1><p>AxiTrades has not enabled this service payment option.</p><a href="/">Return to AxiTrades</a></body></html>');
    }
    const name = escapeHtml(c.name);
    const description = escapeHtml(c.description);
    const min = c.min.toFixed(2);
    const max = c.max.toFixed(2);
    return res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${name} | AxiTrades</title>
<style>body{margin:0;background:#f4f6f9;color:#172033;font:16px Inter,system-ui,sans-serif}.wrap{max-width:520px;margin:7vh auto;padding:20px}.card{background:#fff;border:1px solid #e2e7ef;border-radius:18px;padding:30px;box-shadow:0 18px 55px #17203312}h1{font-size:27px;margin:0 0 12px}.muted{color:#657086;line-height:1.6}label{display:block;font-weight:650;margin:20px 0 8px}input{box-sizing:border-box;width:100%;padding:14px;border:1px solid #ccd4e0;border-radius:10px;font:inherit}button{width:100%;margin-top:22px;padding:15px;border:0;border-radius:10px;background:#c8102e;color:#fff;font-weight:750;font-size:15px}button:disabled{opacity:.55}small{display:block;color:#657086;margin-top:14px;line-height:1.5}.status{margin-top:16px;color:#a11}</style></head>
<body><main class="wrap"><section class="card"><p style="color:#c8102e;font-weight:800;letter-spacing:.12em;font-size:12px">AXITRADES · SERVICE PAYMENT</p><h1>${name}</h1><p class="muted">${description}</p>
<form id="payment"><label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com">\n<label for="paymentType">Payment type</label><select id="paymentType" name="paymentType"><option value="one_time">One-time service payment — enter amount</option><option value="subscription_monthly">Monthly subscription — ${c.monthly.toFixed(2)} / month</option><option value="subscription_annual">Annual subscription — ${c.annual.toFixed(2)} / year</option></select>
<label id="amountLabel" for="amount">Payment amount (USD)</label><input id="amount" name="amount" type="number" min="${min}" max="${max}" step="0.01" required placeholder="${min}">
<small>Enter the agreed service payment. Minimum: $${min}; maximum: $${max}. Card payment is processed by Stripe. This payment is separate from trading deposits and account balances.</small>
<button id="submit" type="submit">Continue to secure card payment</button><p id="status" class="status" role="status" aria-live="polite"></p></form>
<small>After Stripe confirms payment, AxiTrades receives an order notification and begins service fulfilment.</small></section></main>
<script>
const form=document.getElementById('payment'),button=document.getElementById('submit'),status=document.getElementById('status'),amountInput=document.getElementById('amount'),paymentType=document.getElementById('paymentType');
paymentType.addEventListener('change',()=>{const recurring=paymentType.value!=='one_time';amountInput.disabled=recurring;amountInput.required=!recurring;document.getElementById('amountLabel').style.display=recurring?'none':'';amountInput.style.display=recurring?'none':'';});
form.addEventListener('submit',async(e)=>{e.preventDefault();button.disabled=true;status.textContent='Preparing secure checkout…';try{const recurring=paymentType.value!=='one_time';const route=recurring?'/api/service-payments/subscription':'/api/service-payments/checkout';const payload=recurring?{email:form.email.value,interval:paymentType.value==='subscription_monthly'?'month':'year'}:{email:form.email.value,amount:form.amount.value};const r=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok||!d.url)throw new Error(d.error||'Checkout could not be started.');location.assign(d.url);}catch(err){status.textContent=err.message||'Checkout failed.';button.disabled=false;}});
</script></body></html>`);
  });

  app.get('/service-payment/success', (_req, res) => res.redirect('/service-payment?payment=processing'));
  app.post('/api/service-payments/subscription', async (req: any, res: any) => {
    const c = config();
    if (!c.enabled || !c.ready) return res.status(503).json({ error: 'Standalone card payments are not enabled.' });
    const email = String(req.body?.email || '').trim().toLowerCase();
    const interval = String(req.body?.interval || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (interval !== 'month' && interval !== 'year') return res.status(400).json({ error: 'Choose a valid subscription interval.' });
    const amount = interval === 'month' ? c.monthly : c.annual;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return res.status(503).json({ error: 'The selected subscription price has not been configured.' });
    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured.' });
    const amountMinor = Math.round(amount * 100);
    const orderId = `SUB-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    try {
      const db = await ensureTable();
      await db.query(
        `INSERT INTO axi_service_payment_orders(id,service_name,service_description,customer_email,amount_minor,currency,payment_type,billing_interval,status)
         VALUES($1,$2,$3,$4,$5,'usd','subscription',$6,'pending')`,
        [orderId, c.name, c.description, email, amountMinor, interval]
      );
      const appUrl = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/$/, '');
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        payment_method_types: ['card'],
        customer_email: email,
        line_items: [{
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amountMinor,
            recurring: { interval },
            product_data: { name: c.name, description: c.description }
          }
        }],
        metadata: { paymentPurpose: 'standalone_service', serviceOrderId: orderId, paymentType: 'subscription', billingInterval: interval },
        subscription_data: { metadata: { paymentPurpose: 'standalone_service', serviceOrderId: orderId } },
        success_url: `${appUrl}/service-payment?payment=processing&order=${orderId}`,
        cancel_url: `${appUrl}/service-payment?payment=cancelled`
      }, { idempotencyKey: `axi-service-subscription-${orderId}` });
      await db.query(
        `UPDATE axi_service_payment_orders SET stripe_session_id=$2, stripe_subscription_id=$3, updated_at=NOW() WHERE id=$1`,
        [orderId, session.id, String(session.subscription || '') || null]
      );
      return res.json({ url: session.url });
    } catch (error: any) {
      console.error('[Service payments] Subscription checkout creation failed:', error);
      return res.status(503).json({ error: 'Subscription checkout is temporarily unavailable. No payment was started.' });
    }
  });

  app.post('/api/service-payments/checkout', async (req: any, res: any) => {
    const c = config();
    if (!c.enabled || !c.ready) return res.status(503).json({ error: 'Standalone card payments are not enabled.' });
    const email = String(req.body?.email || '').trim().toLowerCase();
    const amount = Number(req.body?.amount);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!Number.isFinite(amount) || amount < c.min || amount > c.max || Math.round(amount * 100) !== amount * 100) {
      return res.status(400).json({ error: `Enter an amount between $${c.min.toFixed(2)} and $${c.max.toFixed(2)} USD.` });
    }
    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured.' });
    const amountMinor = Math.round(amount * 100);
    const orderId = `SV-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
    try {
      const db = await ensureTable();
      const appUrl = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/$/, '');
      await db.query(
        `INSERT INTO axi_service_payment_orders(id,service_name,service_description,customer_email,amount_minor,currency,payment_type,status)
         VALUES($1,$2,$3,$4,$5,'usd','one_time','pending')`,
        [orderId, c.name, c.description, email, amountMinor]
      );
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: email,
        line_items: [{
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amountMinor,
            product_data: { name: c.name, description: c.description }
          }
        }],
        metadata: { paymentPurpose: 'standalone_service', serviceOrderId: orderId },
        payment_intent_data: { metadata: { paymentPurpose: 'standalone_service', serviceOrderId: orderId } },
        success_url: `${appUrl}/service-payment?payment=processing&order=${orderId}`,
        cancel_url: `${appUrl}/service-payment?payment=cancelled`
      }, { idempotencyKey: `axi-service-one-time-${orderId}` });
      await db.query(
        `UPDATE axi_service_payment_orders SET stripe_session_id=$2, updated_at=NOW() WHERE id=$1`,
        [orderId, session.id]
      );
      return res.json({ url: session.url });
    } catch (error: any) {
      console.error('[Service payments] Checkout creation failed:', error);
      return res.status(503).json({ error: 'Checkout is temporarily unavailable. No payment was started.' });
    }
  });
}
