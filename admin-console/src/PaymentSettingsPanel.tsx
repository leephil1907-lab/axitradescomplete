import { useEffect, useState } from 'react';
import { Plus, Trash2, Save, RotateCcw } from 'lucide-react';
import { resolveCryptoAsset, cryptoAssetTitle, CRYPTO_FALLBACK_ICON } from '../../src/data/cryptoAssets';

/**
 * Structured editor for the payment destinations customers see on the Funds page.
 *
 * This screen used to be one large JSON textarea. It worked, but editing a wallet
 * address or a bank account number meant hand-editing JSON and risking a syntax
 * error that silently dropped the whole configuration. Every field the Funds view
 * actually reads now has a labelled input, and the object shape saved to the
 * server is unchanged, so nothing downstream has to change.
 */

type Row = Record<string, any>;

interface Props {
  methods: Row | null;
  source: string;
  busy: boolean;
  onSave: (updated: Row) => Promise<void>;
}

const BANK_FIELDS: { key: string; label: string; placeholder?: string; type?: string }[] = [
  { key: 'bankName', label: 'Bank name', placeholder: 'e.g. First National Bank' },
  { key: 'accountName', label: 'Account holder', placeholder: 'e.g. Axi Trades Ltd' },
  { key: 'accountNumber', label: 'Account number', placeholder: 'e.g. 0123456789' },
  { key: 'swiftBic', label: 'SWIFT / BIC', placeholder: 'e.g. FNBAUS33' },
  { key: 'routingNumber', label: 'Routing / sort code', placeholder: 'e.g. 021000021' },
  { key: 'bankAddress', label: 'Bank address', placeholder: 'Street, city, country' },
  { key: 'supportEmail', label: 'Support email for receipts', placeholder: 'support@axitrades.com' },
];

const PROVIDERS = ['skrill', 'neteller', 'paypal'];

export default function PaymentSettingsPanel({ methods, source, busy, onSave }: Props) {
  const [draft, setDraft] = useState<Row | null>(null);
  const [dirty, setDirty] = useState(false);

  // Re-seed the form whenever the server hands us a fresh configuration, but
  // never over an edit the administrator is in the middle of making.
  useEffect(() => {
    if (methods && !dirty) setDraft(JSON.parse(JSON.stringify(methods)));
  }, [methods, dirty]);

  if (!draft) return <div className="empty-panel">Payment configuration is unavailable from the backend.</div>;

  const bank = draft.bankTransfer || {};
  const instant = draft.instantTransfer || {};
  const instantAccounts: Row[] = Array.isArray(instant.methods) ? instant.methods : [];
  const crypto: Row[] = Array.isArray(draft.crypto) ? draft.crypto : [];

  const set = (patch: Row) => { setDraft({ ...draft, ...patch }); setDirty(true); };
  const setBank = (patch: Row) => set({ bankTransfer: { ...bank, ...patch } });
  const setInstant = (patch: Row) => set({ instantTransfer: { ...instant, ...patch } });
  const setProvider = (provider: string, patch: Row) => set({ [provider]: { ...(draft[provider] || {}), ...patch } });
  const setAccounts = (next: Row[]) => setInstant({ methods: next });
  const setCrypto = (next: Row[]) => set({ crypto: next });

  /** Ensures each provider has an entry so it can be filled in from this screen. */
  const updateProviderAccount = (provider: string, patch: Row) => {
    const existingIndex = instantAccounts.findIndex((a) => String(a.provider || '').toLowerCase() === provider);
    if (existingIndex === -1) {
      setAccounts([...instantAccounts, { provider, account: '', accountName: '', instructions: '', enabled: true, ...patch }]);
      return;
    }
    const next = instantAccounts.map((a, i) => (i === existingIndex ? { ...a, ...patch } : a));
    setAccounts(next);
  };

  const cardDisabled = !draft.cardEnabled;

  return (
    <div className="payment-settings">
      {/* ── Bank transfer ─────────────────────────────────────────────── */}
      <article className="panel">
        <div className="panel-head">
          <div><h3>Bank transfer</h3><p>Shown on the customer Funds page as the bank account to pay into.</p></div>
          <label className="toggle-row">
            <input type="checkbox" checked={Boolean(bank.enabled)} onChange={(e) => setBank({ enabled: e.target.checked })} />
            <span>{bank.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>
        <div className="form-grid">
          {BANK_FIELDS.map((field) => (
            <label key={field.key} className="form-field">
              {field.label}
              <input
                value={String(bank[field.key] || '')}
                placeholder={field.placeholder}
                onChange={(e) => setBank({ [field.key]: e.target.value })}
              />
            </label>
          ))}
          <label className="form-field full-span">
            Instructions shown to the customer
            <textarea
              rows={2}
              value={String(bank.instructions || '')}
              placeholder="Transfer the exact amount, then upload your receipt for manual review."
              onChange={(e) => setBank({ instructions: e.target.value })}
            />
          </label>
          <label className="form-field">
            Minimum deposit (USD)
            <input type="number" min="0" value={String(bank.minDeposit ?? '')} onChange={(e) => setBank({ minDeposit: Number(e.target.value) })} />
          </label>
          <label className="form-field">
            Maximum deposit (USD)
            <input type="number" min="0" value={String(bank.maxDeposit ?? '')} onChange={(e) => setBank({ maxDeposit: Number(e.target.value) })} />
          </label>
        </div>
      </article>

      {/* ── Crypto wallets ────────────────────────────────────────────── */}
      <article className="panel">
        <div className="panel-head">
          <div><h3>Crypto receiving wallets</h3><p>Each enabled wallet is selectable on the Funds page with its address and network.</p></div>
          <button type="button" className="row-button" onClick={() => setCrypto([...crypto, { id: `crypto-${Date.now()}`, asset: '', label: '', network: '', address: '', memo: '', enabled: true }])}>
            <Plus size={13} /> Add wallet
          </button>
        </div>
        {crypto.length === 0 && <p className="empty-inline">No wallets configured.</p>}
        <div className="crypto-list">
          {crypto.map((wallet, index) => {
            const coin = resolveCryptoAsset({ asset: wallet.asset, label: wallet.label, network: wallet.network });
            return (
            <div key={String(wallet.id || index)} className="crypto-card">
              <div className="crypto-card-head">
                <b className="crypto-card-title">
                  <img
                    src={coin.known ? coin.icon : CRYPTO_FALLBACK_ICON}
                    alt=""
                    className="crypto-card-coin"
                  />
                  {coin.known ? cryptoAssetTitle(coin, wallet.network) : (wallet.label || wallet.asset || 'New wallet')}
                </b>
                <div className="inline-actions">
                  <label className="toggle-row">
                    <input type="checkbox" checked={Boolean(wallet.enabled)} onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, enabled: e.target.checked } : w))} />
                    <span>{wallet.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                  <button type="button" className="row-button danger" onClick={() => setCrypto(crypto.filter((_, i) => i !== index))}><Trash2 size={13} /> Remove</button>
                </div>
              </div>
              <div className="form-grid">
                <label className="form-field">Asset
                  <input value={String(wallet.asset || '')} placeholder="USDT" onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, asset: e.target.value.toUpperCase() } : w))} />
                </label>
                <label className="form-field">Label shown to customers
                  <input value={String(wallet.label || '')} placeholder="Tether (USDT) — TRC20" onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, label: e.target.value } : w))} />
                </label>
                <label className="form-field">Network
                  <input value={String(wallet.network || '')} placeholder="TRC20" onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, network: e.target.value } : w))} />
                </label>
                <label className="form-field">Memo / tag (optional)
                  <input value={String(wallet.memo || '')} placeholder="Required for some exchanges" onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, memo: e.target.value } : w))} />
                </label>
                <label className="form-field full-span">Wallet address
                  <input className="mono-input" value={String(wallet.address || '')} placeholder="Paste the receiving address" onChange={(e) => setCrypto(crypto.map((w, i) => i === index ? { ...w, address: e.target.value.trim() } : w))} />
                </label>
              </div>
            </div>
            );
          })}
        </div>
      </article>

      {/* ── Instant transfer ──────────────────────────────────────────── */}
      <article className="panel">
        <div className="panel-head">
          <div><h3>Instant transfer</h3><p>Per-provider receiving accounts. Each enabled account appears as its own method on the Funds page.</p></div>
          <label className="toggle-row">
            <input type="checkbox" checked={Boolean(instant.enabled)} onChange={(e) => setInstant({ enabled: e.target.checked })} />
            <span>{instant.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>
        <div className="form-grid">
          {PROVIDERS.map((provider) => {
            const account = instantAccounts.find((a) => String(a.provider || '').toLowerCase() === provider) || {};
            const label = provider === 'paypal' ? 'PayPal' : provider === 'skrill' ? 'Skrill' : 'Neteller';
            return (
              <div key={provider} className="form-field full-span provider-row">
                <div className="provider-head">
                  <b>{label}</b>
                  <label className="toggle-row">
                    <input type="checkbox" checked={account.enabled !== false && Boolean(account.account || account.email)} onChange={(e) => updateProviderAccount(provider, { enabled: e.target.checked })} />
                    <span>{account.account || account.email ? 'Enabled' : 'Add an account'}</span>
                  </label>
                </div>
                <input
                  value={String(account.account || account.email || '')}
                  placeholder={`${label} receiving email or account`}
                  onChange={(e) => updateProviderAccount(provider, { account: e.target.value, email: e.target.value, enabled: true })}
                />
                <input
                  value={String(account.instructions || '')}
                  placeholder="Instructions shown with this account (optional)"
                  onChange={(e) => updateProviderAccount(provider, { instructions: e.target.value })}
                />
              </div>
            );
          })}
        </div>
        <label className="form-field full-span">
          General instant-transfer instructions
          <textarea rows={2} value={String(instant.instructions || '')} onChange={(e) => setInstant({ instructions: e.target.value })} />
        </label>
      </article>

      {/* ── Legacy wallets ────────────────────────────────────────────── */}
      <article className="panel">
        <div className="panel-head"><div><h3>Direct wallet methods</h3><p>Legacy standalone PayPal, Skrill and Neteller entries. Prefer Instant transfer above.</p></div></div>
        <div className="form-grid">
          {PROVIDERS.map((provider) => {
            const entry = draft[provider] || {};
            const label = provider === 'paypal' ? 'PayPal' : provider === 'skrill' ? 'Skrill' : 'Neteller';
            return (
              <div key={provider} className="form-field full-span provider-row">
                <div className="provider-head">
                  <b>{label}</b>
                  <label className="toggle-row">
                    <input type="checkbox" checked={Boolean(entry.enabled)} onChange={(e) => setProvider(provider, { enabled: e.target.checked })} />
                    <span>{entry.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>
                <input value={String(entry.account || entry.email || '')} placeholder={`${label} account email`} onChange={(e) => setProvider(provider, { account: e.target.value, email: e.target.value })} />
              </div>
            );
          })}
        </div>
      </article>

      {/* ── Platform controls ─────────────────────────────────────────── */}
      <article className="panel">
        <div className="panel-head"><div><h3>Platform rules</h3><p>Applies to every funding route.</p></div></div>
        <div className="form-grid">
          <label className="form-field">
            Payment maintenance message
            <input value={String(draft.maintenanceMode || '')} placeholder="Leave empty to keep deposits open" onChange={(e) => set({ maintenanceMode: e.target.value || null })} />
          </label>
          <label className="form-field">
            KYC required before deposit
            <select value={draft.requireKycForDeposit === false ? 'no' : 'yes'} onChange={(e) => set({ requireKycForDeposit: e.target.value === 'yes' })}>
              <option value="yes">Yes — verified customers only</option>
              <option value="no">No — allow deposits before verification</option>
            </select>
          </label>
          <div className="form-field full-span">
            <span>Card payments</span>
            <p className="muted-inline">
              {cardDisabled
                ? 'Card payments are off: STRIPE_SECRET_KEY and a publishable key (STRIPE_PUBLISHABLE_KEY or VITE_STRIPE_PUBLISHABLE_KEY) are not both set on the server.'
                : 'Card payments are on, processed by Stripe.'}
            </p>
          </div>
        </div>
      </article>

      <div className="payment-save-bar">
        <span className={dirty ? 'save-state dirty' : 'save-state'}>
          {dirty ? 'Unsaved changes' : `Latest saved configuration is live (${source})`}
        </span>
        <div className="inline-actions">
          <button type="button" className="row-button" disabled={!dirty || busy} onClick={() => { setDraft(JSON.parse(JSON.stringify(methods || {}))); setDirty(false); }}>
            <RotateCcw size={13} /> Discard edits
          </button>
          <button
            type="button"
            className="primary"
            disabled={!dirty || busy || source !== 'postgres'}
            onClick={async () => { await onSave(draft); setDirty(false); }}
          >
            <Save size={14} /> {busy ? 'Saving…' : 'Save payment settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
