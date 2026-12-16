import { useState } from 'react';
import { Save, RotateCcw, Check } from 'lucide-react';
import {
  PAYMENT_CATALOG,
  PAYMENT_REGION_LABELS,
  PAYMENT_REGIONS,
  type PaymentMethodCatalogEntry,
  type PaymentRegion,
} from '../../src/data/paymentCatalog';

/**
 * Global payment-method switchboard.
 *
 * The Funds page draws its method tiles from this list. Every entry in
 * src/data/paymentCatalog.ts is a method Axi publishes on its regional
 * "Deposits and Withdrawals" pages — name, currencies, limits, timing and
 * brand mark come from there. What an administrator sets here is only the part
 * Axi cannot publish: whether the method is switched on for customers, and the
 * receiving details for it (bank account, wallet address, e-wallet email).
 *
 * Nothing is prefilled with a plausible-looking account. An enabled method with
 * no receiving details is shown to customers as unavailable until the
 * administrator fills them in, so an empty field can never turn into a fake
 * destination.
 */

type Row = Record<string, any>;

interface MethodState {
  enabled: boolean;
  /** Bank-style receiving details. */
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  swiftBic?: string;
  routingNumber?: string;
  bankAddress?: string;
  /** E-wallet / mobile money receiving account. */
  account?: string;
  /** Crypto receiving address. */
  address?: string;
  network?: string;
  memo?: string;
  /** Free-text instructions shown under the method on the Funds page. */
  instructions?: string;
  minDeposit?: string;
  maxDeposit?: string;
  timeToAccount?: string;
  fees?: string;
}

interface Props {
  /** The whole admin payment-method object as the server returns it. */
  methods: Row | null;
  source: string;
  busy: boolean;
  onSave: (updated: Row) => Promise<void>;
}

const RECEIVING_FIELDS: Record<string, { key: keyof MethodState; label: string; placeholder: string; mono?: boolean }[]> = {
  card: [],
  bank: [
    { key: 'bankName', label: 'Bank name', placeholder: 'The bank customers should pay into' },
    { key: 'accountName', label: 'Account holder', placeholder: 'Name on the account' },
    { key: 'accountNumber', label: 'Account number / IBAN', placeholder: 'Receiving account number', mono: true },
    { key: 'swiftBic', label: 'SWIFT / BIC', placeholder: 'Bank SWIFT code', mono: true },
    { key: 'routingNumber', label: 'Routing / sort code', placeholder: 'Optional' },
    { key: 'bankAddress', label: 'Bank address', placeholder: 'Street, city, country' },
  ],
  wallet: [
    { key: 'account', label: 'Receiving email or account', placeholder: 'The e-wallet account customers should pay' },
  ],
  crypto: [
    { key: 'address', label: 'Wallet address', placeholder: 'Receiving wallet address', mono: true },
    { key: 'network', label: 'Network', placeholder: 'e.g. TRC20, ERC20, Bitcoin' },
    { key: 'memo', label: 'Memo / tag (optional)', placeholder: 'Required by some exchanges' },
  ],
  local: [
    { key: 'bankName', label: 'Bank name', placeholder: 'Local receiving bank or provider' },
    { key: 'accountName', label: 'Account holder', placeholder: 'Name on the account' },
    { key: 'accountNumber', label: 'Account number / wallet number', placeholder: 'Receiving account', mono: true },
    { key: 'bankAddress', label: 'Bank address', placeholder: 'Optional' },
  ],
  cash: [
    { key: 'account', label: 'Beneficiary / provider code', placeholder: 'Who the payment is made out to' },
    { key: 'instructions', label: 'Payment instructions', placeholder: 'How the customer completes this payment' },
  ],
};

function defaultsFor(entry: PaymentMethodCatalogEntry): MethodState {
  return {
    enabled: false,
    bankName: '', accountName: '', accountNumber: '', swiftBic: '', routingNumber: '', bankAddress: '',
    account: '', address: '', network: '', memo: '', instructions: '',
    minDeposit: entry.minDeposit, maxDeposit: entry.maxDeposit,
    timeToAccount: entry.timeToAccount, fees: entry.fees,
  };
}

/** Pulls the admin's saved overrides for a catalogue entry out of the API object. */
function readSaved(methods: Row, entry: PaymentMethodCatalogEntry): MethodState {
  const base = defaultsFor(entry);
  const catalog = methods.paymentCatalog && typeof methods.paymentCatalog === 'object' ? methods.paymentCatalog : {};
  const saved = catalog[entry.id] || {};
  // Crypto rows are stored as an array with one wallet per network; the first
  // enabled one for this method's asset is the one the admin edits here.
  if (entry.category === 'crypto' && Array.isArray(methods.crypto)) {
    const wallets = methods.crypto.filter((w: Row) => String(w.asset || '').toUpperCase() === 'USDT' || entry.id === 'crypto');
    const first = wallets.find((w: Row) => w.enabled !== false) || wallets[0];
    if (first && !saved.address) {
      return { ...base, ...saved, address: first.address || '', network: first.network || '', memo: first.memo || '', enabled: Boolean(first.enabled) };
    }
  }
  if (entry.id === 'bank-transfer' && methods.bankTransfer && !saved.bankName) {
    const b = methods.bankTransfer || {};
    return {
      ...base, ...saved,
      enabled: Boolean(b.enabled ?? saved.enabled),
      bankName: b.bankName || '', accountName: b.accountName || '', accountNumber: b.accountNumber || '',
      swiftBic: b.swiftBic || '', routingNumber: b.routingNumber || '', bankAddress: b.bankAddress || '',
      instructions: b.instructions || '',
    };
  }
  const legacy = methods[entry.id];
  if (legacy && typeof legacy === 'object' && !saved.account && legacy.account) {
    return { ...base, ...saved, account: legacy.account || legacy.email || '', enabled: Boolean(legacy.enabled) };
  }
  return { ...base, ...saved };
}

export default function GlobalPaymentCatalogPanel({ methods, source, busy, onSave }: Props) {
  const [draft, setDraft] = useState<Row | null>(null);
  const [dirty, setDirty] = useState(false);
  const [regionFilter, setRegionFilter] = useState<PaymentRegion | 'all'>('all');

  if (!methods) return <div className="empty-panel">Payment configuration is unavailable from the backend.</div>;

  const state: Row = draft || (methods.paymentCatalog && typeof methods.paymentCatalog === 'object' ? methods.paymentCatalog : {});
  // Seed from the read path so an admin who has never opened this screen still
  // sees the bank account and crypto wallets that are already live.
  const seed: Row = draft || Object.fromEntries(PAYMENT_CATALOG.map(entry => [entry.id, readSaved(methods, entry)]));

  const visible = PAYMENT_CATALOG.filter(entry => regionFilter === 'all' || entry.regions.includes(regionFilter));

  const getState = (entry: PaymentMethodCatalogEntry): MethodState => ({ ...defaultsFor(entry), ...(seed[entry.id] || {}) });

  const setEntry = (entry: PaymentMethodCatalogEntry, patch: Partial<MethodState>) => {
    const next = { ...seed, [entry.id]: { ...getState(entry), ...patch } };
    setDraft(next);
    setDirty(true);
  };

  return (
    <div className="payment-settings global-catalog">
      <style>{`
        .global-catalog .catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
        .global-catalog .catalog-card { border: 1px solid rgba(255,255,255,.09); border-radius: 6px; padding: 14px; background: rgba(255,255,255,.02); }
        .global-catalog .catalog-card.on { border-color: rgba(228,0,46,.55); background: rgba(228,0,46,.06); }
        .global-catalog .catalog-head { display: flex; align-items: center; gap: 10px; }
        .global-catalog .catalog-icon { width: 46px; height: 26px; display: flex; align-items: center; justify-content: center; background: #fff; border-radius: 3px; padding: 3px; flex-shrink: 0; }
        .global-catalog .catalog-icon img { max-width: 100%; max-height: 100%; object-fit: contain; }
        .global-catalog .catalog-title { flex: 1; min-width: 0; }
        .global-catalog .catalog-title b { display: block; font-size: .86rem; }
        .global-catalog .catalog-title small { color: #8A8A8E; font-size: .7rem; }
        .global-catalog .catalog-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 8px 0 0; font-size: .68rem; color: #9A9AA0; }
        .global-catalog .catalog-meta span b { color: #D8D8DC; font-weight: 500; }
        .global-catalog .catalog-fields { margin-top: 10px; display: grid; gap: 6px; }
        .global-catalog .catalog-fields label { font-size: .66rem; color: #8A8A8E; display: grid; gap: 3px; }
        .global-catalog .catalog-fields input { width: 100%; }
        .global-catalog .icon-missing { font-size: .66rem; color: #C98A00; }
        .global-catalog .region-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
        .global-catalog .region-chips button { padding: 5px 10px; border-radius: 3px; border: 1px solid rgba(255,255,255,.12); background: transparent; color: #C8C8CE; font-size: .7rem; cursor: pointer; }
        .global-catalog .region-chips button.on { background: #fff; color: #0B0B0D; border-color: #fff; }
      `}</style>

      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>Global payment methods</h3>
            <p>The full Axi method list — cards, bank transfers, mobile money, e-wallets and crypto in every region. Switch a method on and fill in where the money should go.</p>
          </div>
        </div>

        <div className="region-chips" role="tablist" aria-label="Filter by region">
          <button type="button" className={regionFilter === 'all' ? 'on' : ''} onClick={() => setRegionFilter('all')}>All regions ({PAYMENT_CATALOG.length})</button>
          {PAYMENT_REGIONS.map(region => (
            <button
              key={region}
              type="button"
              className={regionFilter === region ? 'on' : ''}
              onClick={() => setRegionFilter(region)}
            >
              {PAYMENT_REGION_LABELS[region]} ({PAYMENT_CATALOG.filter(e => e.regions.includes(region)).length})
            </button>
          ))}
        </div>

        <div className="catalog-grid">
          {visible.map(entry => {
            const st = getState(entry);
            const fields = RECEIVING_FIELDS[entry.category] || [];
            return (
              <div key={entry.id} className={`catalog-card${st.enabled ? ' on' : ''}`}>
                <div className="catalog-head">
                  <span className="catalog-icon"><img src={entry.icon} alt="" /></span>
                  <span className="catalog-title">
                    <b>{entry.name}{entry.currencyTag ? ` (${entry.currencyTag})` : ''}</b>
                    <small>{entry.regions.map(r => PAYMENT_REGION_LABELS[r]).join(' · ')}</small>
                  </span>
                  <label className="toggle-row" title="Show this method to customers">
                    <input type="checkbox" checked={Boolean(st.enabled)} onChange={e => setEntry(entry, { enabled: e.target.checked })} />
                    <span>{st.enabled ? 'On' : 'Off'}</span>
                  </label>
                </div>
                <div className="catalog-meta">
                  <span>Currencies <b>{entry.currencies.join(', ')}</b></span>
                  <span>Min <b>{st.minDeposit || entry.minDeposit}</b></span>
                  <span>Max <b>{st.maxDeposit || entry.maxDeposit}</b></span>
                  <span>Time <b>{st.timeToAccount || entry.timeToAccount}</b></span>
                  <span>Fees <b>{st.fees || entry.fees}</b></span>
                </div>
                {st.enabled && fields.length > 0 && (
                  <div className="catalog-fields">
                    {fields.map(f => (
                      <label key={`${entry.id}-${f.key}`}>
                        {f.label}
                        <input
                          className={f.mono ? 'mono-input' : ''}
                          value={String((st as any)[f.key] || '')}
                          placeholder={f.placeholder}
                          onChange={e => setEntry(entry, { [f.key]: e.target.value } as Partial<MethodState>)}
                        />
                      </label>
                    ))}
                    {entry.category === 'card' && (
                      <p className="muted-inline">Cards are processed by Stripe and need no receiving account here.</p>
                    )}
                  </div>
                )}
                {st.enabled && fields.length === 0 && entry.category !== 'card' && (
                  <p className="icon-missing">This method has no receiving fields defined — check src/data/paymentCatalog.ts.</p>
                )}
              </div>
            );
          })}
        </div>
      </article>

      <div className="payment-save-bar">
        <span className={dirty ? 'save-state dirty' : 'save-state'}>
          {dirty ? 'Unsaved changes' : `Global list matches the server (${source})`}
        </span>
        <div className="inline-actions">
          <button type="button" className="row-button" disabled={!dirty || busy} onClick={() => { setDraft(null); setDirty(false); }}>
            <RotateCcw size={13} /> Discard edits
          </button>
          <button
            type="button"
            className="primary"
            disabled={!dirty || busy || source !== 'postgres'}
            onClick={async () => {
              const next: Row = { ...methods, paymentCatalog: seed };
              // Keep the legacy top-level keys in step so the older screens and
              // /api/payment-methods agree with the global list.
              const bt = seed['bank-transfer'];
              if (bt) next.bankTransfer = { ...(methods.bankTransfer || {}), ...bt, enabled: Boolean(bt.enabled) };
              /*
               * Do NOT rebuild `crypto` from this panel.
               *
               * PAYMENT_CATALOG has a single `crypto` entry, but the live wallets
               * are a list of rows (BTC, USDT TRC20, ETH, USDC…), each edited in
               * Payment setup -> Crypto receiving wallets. Synthesising a crypto
               * list from the one catalogue entry produced a single malformed
               * wallet (asset CRYPTO / BTC address) that did not match any
               * existing row, and the server's sync then deleted every real
               * wallet. `next.crypto` is carried over from `methods` unchanged.
               */
              for (const key of ['skrill', 'neteller', 'paypal']) {
                const s = seed[key];
                if (s) next[key] = { ...(methods[key] || {}), enabled: Boolean(s.enabled), account: s.account || '' };
              }
              await onSave(next);
              setDirty(false);
            }}
          >
            {dirty ? <Save size={14} /> : <Check size={14} />} {busy ? 'Saving…' : 'Save global payment list'}
          </button>
        </div>
      </div>
    </div>
  );
}
