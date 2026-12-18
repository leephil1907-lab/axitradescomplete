import { useEffect, useState } from 'react';
import { ArrowRight, Check, Minus } from 'lucide-react';
import type { ViewType } from '../types';
import { FUNDING_REGION_PAGES, type FundingRegionSlug } from '../config/sectionRoutes';

/**
 * Public "Deposits and Withdrawals" page.
 *
 * Layout mirrors axi.com/int: full-bleed photographic hero carrying the red ▸
 * marker, a centred claim statement, then one alternating region block per
 * region with its own photograph and a flat "See Payment Options" control.
 *
 * The difference is content, not design. The region buttons open an availability
 * report built only from funding methods this deployment actually has enabled.
 * A region with nothing configured says so rather than printing a plausible
 * table, and every figure below is read from the live payment configuration.
 */

type PublicMethod = {
  id: string;
  name: string;
  type: string;
  countries: string | null;
  currencies: string | null;
  minAmount: number | null;
  maxAmount: number | null;
  detailsOnRequest: boolean;
};

const REGIONS: Array<{ key: string; name: string; image: string; blurb: string; countries: string[] }> = [
  {
    key: 'africa',
    name: 'Africa',
    image: '/media/axi/funding/region-africa.jpg',
    blurb: 'Local bank transfers, instant wallets and crypto across the continent.',
    countries: ['NG', 'ZA', 'KE', 'GH', 'EG', 'TZ', 'UG', 'RW', 'CM', 'CI', 'SN', 'ZM', 'BW', 'MU', 'MA', 'DZ', 'TN'],
  },
  {
    key: 'asia',
    name: 'Asia',
    image: '/media/axi/funding/region-asia.jpg',
    blurb: 'Wallets, bank rails and cards across Asian markets.',
    countries: ['SG', 'MY', 'TH', 'VN', 'ID', 'PH', 'IN', 'CN', 'HK', 'JP', 'KR', 'PK', 'BD', 'LK', 'TW'],
  },
  {
    key: 'europe',
    name: 'Europe',
    image: '/media/axi/funding/region-europe.jpg',
    blurb: 'Cards, bank transfer and e-wallets for European clients.',
    countries: ['GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'IE', 'PT', 'PL', 'SE', 'NO', 'DK', 'FI', 'CH', 'AT', 'CZ', 'RO', 'GR'],
  },
  {
    key: 'latin-america',
    name: 'Latin America',
    image: '/media/axi/funding/region-latin-america.jpg',
    blurb: 'Local payment rails and crypto across the region.',
    countries: ['BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'UY', 'EC', 'BO', 'PY', 'VE', 'CR', 'PA', 'DO', 'GT'],
  },
  {
    key: 'mena',
    name: 'Middle East & North Africa',
    image: '/media/axi/funding/region-mena.jpg',
    blurb: 'Bank transfer, cards and wallets across MENA.',
    countries: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IQ', 'MA', 'DZ', 'TN', 'EG'],
  },
  {
    key: 'north-america',
    name: 'North America',
    image: '/media/axi/funding/region-north-america.jpg',
    blurb: 'Card and crypto funding for North American clients.',
    countries: ['US', 'CA'],
  },
];

const TYPE_LABEL: Record<string, string> = {
  card: 'Card',
  crypto: 'Crypto',
  bank: 'Bank transfer',
  wallet: 'Instant transfer',
  other: 'Other',
};

function limitText(method: PublicMethod): string {
  const cur = method.currencies ? String(method.currencies).split(',')[0].trim() : 'USD';
  const min = method.minAmount === null || method.minAmount === undefined ? null : Number(method.minAmount);
  const max = method.maxAmount === null || method.maxAmount === undefined ? null : Number(method.maxAmount);
  if (min === null && max === null) return 'Set per request';
  if (min !== null && max !== null) return `${min.toLocaleString()} – ${max.toLocaleString()} ${cur}`;
  if (min !== null) return `From ${min.toLocaleString()} ${cur}`;
  return `Up to ${Number(max).toLocaleString()} ${cur}`;
}

interface FundingPageProps {
  setView: (view: ViewType) => void;
  openSignUp: () => void;
  signedIn?: boolean;
  navigate?: (path: string) => void;
}

export default function FundingPage({ setView, openSignUp, signedIn = false, navigate }: FundingPageProps) {
  const [methods, setMethods] = useState<PublicMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeRegion, setActiveRegion] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/payment-methods', { cache: 'no-store' });
        const payload = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setError('Payment configuration could not be loaded. No method is shown as available.');
          setMethods([]);
          return;
        }
        const rows: any[] = Array.isArray(payload?.methods) ? payload.methods : [];
        setMethods(
          rows
            .filter((row) => row && row.active !== false)
            .map((row) => ({
              id: String(row.id || row.name || ''),
              name: String(row.name || row.id || 'Payment method'),
              type: String(row.type || 'other'),
              countries: row.countries ? String(row.countries) : null,
              currencies: row.currencies ? String(row.currencies) : null,
              minAmount: row.minAmount === undefined ? null : row.minAmount,
              maxAmount: row.maxAmount === undefined ? null : row.maxAmount,
              detailsOnRequest: Boolean(row.detailsOnRequest),
            }))
        );
      } catch {
        if (!cancelled) {
          setError('Payment configuration could not be reached. No method is shown as available.');
          setMethods([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Deliberately a plain function, not useMemo: this runs per region inside a
  // map, so memoising it here would call a hook a variable number of times.
  const methodsForRegion = (region: { countries: string[] }) =>
    methods.filter((method) => {
      const list = method.countries
        ? String(method.countries).split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
        : [];
      if (list.length === 0) return true;
      return region.countries.some((code) => list.includes(code));
    });

  const active = activeRegion ? REGIONS.find((r) => r.key === activeRegion) || null : null;
  const activeMethods = active ? methodsForRegion(active) : [];

  return (
    <main className="bg-white">
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden bg-[#090a0d] text-white">
        <img src="/media/axi/funding/hero.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-95" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090a0d]/85 via-[#090a0d]/40 to-transparent" />
        <div className="relative mx-auto max-w-[1320px] px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <nav aria-label="Breadcrumb" className="text-[11px] font-semibold text-white/50">
            <button type="button" onClick={() => setView('home')} className="hover:text-white">Home</button>
            <span className="mx-2 text-white/30">·</span>
            <span className="text-white/80">Deposits and Withdrawals</span>
          </nav>
          <div className="mt-16 max-w-[640px] lg:mt-24">
            <h1 className="text-[44px] font-medium leading-[1.05] tracking-[-.03em] sm:text-[58px] lg:text-[68px]">
              <span className="text-[#e4002e]">▸</span> Deposits<br />and Withdrawals
            </h1>
            <p className="mt-6 max-w-[420px] text-[14px] leading-7 text-white/70">
              Choose from a range of simple and convenient payment methods from top global providers.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Claim ---------- */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1320px] px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-24">
          <h2 className="mx-auto max-w-[760px] text-[34px] font-medium leading-[1.12] tracking-[-.03em] sm:text-[46px] lg:text-[54px]">
            See payment options available <span className="text-[#e4002e]">in your region.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-[560px] text-[13px] leading-6 text-[#54595e]">
            Payment methods and regional availability are shown from the options currently offered to your account.
            If an option is not shown, contact support for availability in your region.
          </p>
        </div>
      </section>

      {/* ---------- Regions ---------- */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1320px] px-4 pb-20 sm:px-6 lg:px-8">
          <div className="space-y-14 lg:space-y-20">
            {REGIONS.map((region, index) => {
              const regionMethods = methodsForRegion(region);
              const isActive = activeRegion === region.key;
              const flipped = index % 2 === 1;
              return (
                <div key={region.key} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
                  <div className={flipped ? 'lg:order-2' : ''}>
                    <div className="overflow-hidden rounded-[24px]">
                      <img src={region.image} alt={region.name} loading="lazy" width={1128} height={800} className="h-full w-full object-cover" />
                    </div>
                  </div>
                  <div className={flipped ? 'lg:order-1' : ''}>
                    <h3 className="text-[38px] font-medium leading-[1.1] tracking-[-.03em] sm:text-[46px]">
                      <span className="text-[#e4002e]">▸</span> {region.name}
                    </h3>
                    <p className="mt-4 max-w-[440px] text-[13px] leading-6 text-[#54595e]">{region.blurb}</p>
                    <div className="mt-7 flex max-w-[440px] items-stretch overflow-hidden rounded-[4px] border border-[#eef0f1]">
                      <button
                        type="button"
                        onClick={() => setActiveRegion(isActive ? null : region.key)}
                        aria-expanded={isActive}
                        className="flex-1 px-5 py-4 text-left text-[13px] font-semibold text-[#131315] transition hover:bg-[#f9f9f9]"
                      >
                        {isActive ? 'Hide payment options' : 'See Payment Options'}
                      </button>
                      <span className="grid w-14 place-items-center bg-[#f5f3ef] text-[#131315]">
                        <span className={`grid h-7 w-7 place-items-center rounded-[6px] bg-[#e4002e] text-white transition ${isActive ? 'rotate-90' : ''}`}>
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      </span>
                    </div>
                    <p className="mt-3 text-[11px] text-[#939699]">
                      {loading
                        ? 'Checking configured methods…'
                        : regionMethods.length === 0
                          ? 'No method is currently enabled for this region.'
                          : `${regionMethods.length} method${regionMethods.length === 1 ? '' : 's'} enabled for this region.`}
                      {navigate && FUNDING_REGION_PAGES[region.key as FundingRegionSlug] && (
                        <>
                          {' '}
                          <a
                            className="font-semibold text-[#e4002e] underline underline-offset-2"
                            data-spa="true"
                            href={FUNDING_REGION_PAGES[region.key as FundingRegionSlug].path}
                            onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(FUNDING_REGION_PAGES[region.key as FundingRegionSlug].path); }}
                          >
                            Funding in {region.name}
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Availability report ---------- */}
      <section className="border-y border-[#eef0f1] bg-[#f9f9f9]" aria-live="polite">
        <div className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#e4002e]">Availability</p>
          <h2 className="mt-4 max-w-[680px] text-[30px] font-normal leading-[1.1] tracking-[-.03em] sm:text-[38px]">
            {active ? `${active.name} — what is actually enabled` : 'Select a region above'}
          </h2>

          {!active && (
            <p className="mt-5 max-w-[620px] text-[13px] leading-6 text-[#54595e]">
              Choose a region to see which payment methods are configured for it. Every row below comes from the
              live payment configuration, including whether a method publishes its details or issues them on request.
            </p>
          )}

          {error && <p className="mt-6 rounded-[4px] border border-[#efc5c8] bg-[#fff5f5] p-4 text-[13px] text-[#9f1722]">{error}</p>}

          {active && !error && (
            <div className="mt-8 overflow-hidden rounded-[6px] border border-[#eef0f1] bg-white">
              <div className="hidden grid-cols-[1.4fr_.8fr_1fr_1.1fr] gap-4 border-b border-[#eef0f1] bg-[#f9f9f9] px-5 py-3 text-[14px] font-medium text-[#54595e] sm:grid">
                <span>Method</span><span>Type</span><span>Limits</span><span>How you pay</span>
              </div>
              {activeMethods.length === 0 ? (
                <p className="px-5 py-8 text-[13px] text-[#54595e]">
                  No funding method is enabled for {active.name} yet. When one is configured for this region it appears here.
                </p>
              ) : (
                <ul>
                  {activeMethods.map((method) => (
                    <li key={method.id} className="grid gap-1 border-b border-[#eef0f1] px-5 py-4 last:border-0 sm:grid-cols-[1.4fr_.8fr_1fr_1.1fr] sm:items-center sm:gap-4">
                      <span className="text-[13px] font-extrabold text-[#131315]">{method.name}</span>
                      <span className="text-[12px] text-[#54595e]">{TYPE_LABEL[method.type] || method.type}</span>
                      <span className="font-mono text-[12px] tabular-nums text-[#54595e]">{limitText(method)}</span>
                      <span className="text-[12px] text-[#54595e]">
                        {method.detailsOnRequest ? 'Details issued on request' : 'Details shown at checkout'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { title: 'Card', body: 'Processed by the payment provider. Your balance changes after the payment is reviewed.' },
              { title: 'Crypto', body: 'Send to the address shown for your request, then declare the transfer for review.' },
              { title: 'Instant transfer', body: 'Request the receiving details and they are issued to you, with an expiry.' },
            ].map((card) => (
              <div key={card.title} className="rounded-[6px] border border-[#eef0f1] bg-white p-5">
                <p className="text-[13px] font-extrabold">{card.title}</p>
                <p className="mt-2 text-[12px] leading-6 text-[#54595e]">{card.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Honest limits ---------- */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1320px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[.9fr_1.1fr]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#e4002e]">Before you deposit</p>
              <h2 className="mt-4 text-[30px] font-normal leading-[1.1] tracking-[-.03em] sm:text-[38px]">
                Nothing is credited automatically.
              </h2>
            </div>
            <ul className="grid gap-3">
              {[
                'A deposit request is recorded as pending. Your balance does not change until it is verified.',
                "Card payments are confirmed by the provider's signed webhook, then reviewed before crediting.",
                'Crypto transfers need the transaction hash you declared; that hash cannot be reused on another request.',
                'Instant-transfer details expire, so an old receiving account is never shown as current.',
                'Withdrawals are checked against your available balance, which already excludes pending payouts.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-[13px] leading-6 text-[#242528]">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e4002e]/10 text-[#e4002e]">
                    <Check className="h-3 w-3" />
                  </span>
                  {item}
                </li>
              ))}
              <li className="flex items-start gap-3 text-[13px] leading-6 text-[#54595e]">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#eef0f1] text-[#939699]">
                  <Minus className="h-3 w-3" />
                </span>
                Outbound payouts require a configured payment provider. Until one is connected, approved withdrawals are recorded but not transmitted.
              </li>
            </ul>
          </div>
          <div className="mt-10 flex flex-wrap gap-3">
            {signedIn ? (
              <button type="button" onClick={() => setView('deposit')} className="rounded-[6px] bg-[#e4002e] px-6 py-3.5 text-[14px] font-medium text-white hover:bg-[#b20024]">
                Fund your account
              </button>
            ) : (
              <>
                <button type="button" onClick={openSignUp} className="rounded-[6px] bg-[#e4002e] px-6 py-3.5 text-[14px] font-medium text-white hover:bg-[#b20024]">
                  Open an account
                </button>
                <button type="button" onClick={() => setView('login')} className="rounded-[3px] border border-[#c4c8cc] px-6 py-3.5 text-[14px] font-medium text-[#131315] hover:border-[#131315]">
                  Fund an existing account
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
