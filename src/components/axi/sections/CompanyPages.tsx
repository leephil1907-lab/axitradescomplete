import { ArrowRight, ArrowUpRight, Mail, MessageCircle, HelpCircle, Briefcase, MapPin } from 'lucide-react';
import PageHero from '../PageHero';
import {
  CAREERS_OPENINGS, CAREERS_VALUES, CSR_PILLARS, CONTACT_CHANNELS,
  ISLAMIC_FEATURES, ISLAMIC_FAQS, FUNDING_REGIONS, FUNDING_STEPS,
} from '../../../data/sectionContent';
import { COMPANY_PAGES, FUNDING_REGION_PAGES, type CompanySlug, type FundingRegionSlug } from '../../../config/sectionRoutes';
import type { ViewType } from '../../../types';
import { AXI_COMPANY_PROFILE } from '../../../data';
import companyArt from '../../../assets/axi-official/axi_brand_refresh.jpg';
import sponsorshipArt from '../../../assets/images/mancity_dpworld_partnership_1786474036247.jpg';
import fundingHero from '../../../assets/axi-official/axi_desktop_hero.jpg';

/* ------------------------------------------------------------------ *
 * Careers
 * ------------------------------------------------------------------ */
export function CareersPage({ setView, showToast }: { setView: (view: string) => void; showToast?: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Company / Careers"
        title="Build the future of trading with us"
        description="We are a remote-first team building a regulated, client-first trading platform. Find your next role below."
        image={companyArt}
      >
        <a className="home-button home-button-primary" href="#openings">View openings <ArrowRight size={17} aria-hidden="true" /></a>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>HOW WE WORK</p>
        <h2 className="home-heading">What we value</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {CAREERS_VALUES.map(v => (
            <article key={v.title} className="section-feature-card reference-cut">
              <h3>{v.title}</h3>
              <p>{v.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="openings" className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OPEN POSITIONS</p>
        <h2 className="home-heading">{CAREERS_OPENINGS.length} roles open right now</h2>
        <div className="job-list reference-cut">
          {CAREERS_OPENINGS.map(job => (
            <div key={job.title} className="job-row">
              <span className="job-title">{job.title}</span>
              <span className="job-meta">{job.team}</span>
              <span className="job-meta"><MapPin size={12} aria-hidden="true" /> {job.location}</span>
              <span className="job-meta">{job.type}</span>
            </div>
          ))}
        </div>
        <div className="section-cta-band reference-cut section-cta-gap">
          <div>
            <h2 className="home-heading">Don’t see your role?</h2>
            <p className="reference-lede">Send your CV to the support team and we will keep it on file.</p>
          </div>
          <div className="reference-actions">
            <button type="button" className="home-button home-button-primary" onClick={() => setView('support')}>
              Contact us <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * CSR
 * ------------------------------------------------------------------ */
export function CsrPage({ setView }: { setView: (view: string) => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Company / Responsibility"
        title="Corporate social responsibility"
        description="Trading carries risk, so we invest in education and responsible-trading standards alongside our community partnerships."
      />
      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OUR PILLARS</p>
        <h2 className="home-heading">Four commitments</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {CSR_PILLARS.map(p => (
            <article key={p.title} className="section-feature-card reference-cut">
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
        <div className="section-cta-band reference-cut section-cta-gap">
          <div>
            <h2 className="home-heading">Learn before you trade</h2>
            <p className="reference-lede">Our academy is free and open to everyone — the best risk management is understanding the product.</p>
          </div>
          <div className="reference-actions">
            <button type="button" className="home-button home-button-primary" onClick={() => setView('academy')}>
              Open the academy <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Sponsorship
 * ------------------------------------------------------------------ */
const SPONSORSHIPS = [
  {
    title: 'Manchester City',
    body: 'Axi has proudly partnered with eight-time Premier League Champions Manchester City since 2020 — a shared passion for the edge, on and off the pitch.',
  },
  {
    title: 'Manchester City Women',
    body: 'In 2023 the partnership expanded to include Manchester City Women, supporting the women’s team as the club’s global trading partner.',
  },
  {
    title: 'DP World Tour',
    body: 'Axi is the Official Online Trading Partner of the DP World Tour, bringing the same discipline — timing, precision and conviction — to championship golf.',
  },
];

export function SponsorshipPage({ setView }: { setView: (view: string) => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Company / Sponsorship"
        title="Passion for the edge, passion for football"
        description="United by a shared passion for the edge, Axi has proudly partnered with eight-time Premier League Champions Manchester City since 2020."
        image={sponsorshipArt}
      />
      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OUR PARTNERSHIPS</p>
        <h2 className="home-heading">Where sport meets the markets</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {SPONSORSHIPS.map(p => (
            <article key={p.title} className="section-feature-card reference-cut">
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
        <div className="section-cta-band reference-cut section-cta-gap">
          <div>
            <h2 className="home-heading">More about Axi</h2>
            <p className="reference-lede">The broker behind the partnerships — our story, offices and the team behind the platform.</p>
          </div>
          <div className="reference-actions">
            <button type="button" className="home-button home-button-primary" onClick={() => setView('about')}>
              About us <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="home-button reference-outline" onClick={() => setView('partners')}>
              Partner with us
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Contact
 * ------------------------------------------------------------------ */
export function ContactPage({ setView, showToast }: { setView: (view: string) => void; showToast?: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Company / Contact"
        title="Contact us"
        description="Questions about your account, funding or our services? We are here to help."
      />
      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>HOW TO REACH US</p>
        <h2 className="home-heading">Three ways to get in touch</h2>
        <div className="section-feature-grid">
          {CONTACT_CHANNELS.map(c => (
            <article key={c.title} className="section-feature-card reference-cut">
              {c.title === 'Live chat' ? <MessageCircle size={18} aria-hidden="true" /> : c.title === 'Email us' ? <Mail size={18} aria-hidden="true" /> : <HelpCircle size={18} aria-hidden="true" />}
              <h3>{c.title}</h3>
              <p>{c.detail}</p>
              <div className="reference-actions content-card-actions">
                <button
                  type="button"
                  className="home-button home-button-primary"
                  onClick={() => {
                    if (c.action === 'support') setView('support');
                    else showToast?.('Open the chat from the red icon in the corner of any page.', 'info');
                  }}
                >
                  {c.title === 'Live chat' ? 'Open chat' : c.title === 'Email us' ? 'Message us' : 'Visit help centre'}
                </button>
              </div>
            </article>
          ))}
        </div>
        <p className="section-note">
          For account-specific requests we may ask you to verify your identity before we can discuss your account.
        </p>
      </section>
      <section aria-labelledby="official-contact-title" className="home-shell reference-band">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <p className="home-kicker"><span aria-hidden="true">/// </span>OFFICIAL CONTACT DETAILS</p>
          <h2 id="official-contact-title" className="home-heading">Axi Australia</h2>
          <p className="mt-4 text-sm leading-6 text-slate-600">These contact details are for Axi Australia. The entity and contact route applicable to you depend on your location and customer agreement.</p>
          <div className="mt-5 grid gap-4 text-sm text-slate-700 md:grid-cols-2">
            <p className="flex items-start gap-2"><MapPin size={18} className="mt-0.5 shrink-0 text-brand-red" aria-hidden="true" />{AXI_COMPANY_PROFILE.entities[0].address}</p>
            <p className="flex items-start gap-2"><Mail size={18} className="mt-0.5 shrink-0 text-brand-red" aria-hidden="true" /><a className="font-semibold text-brand-red hover:underline" href={`mailto:${AXI_COMPANY_PROFILE.contact.email}`}>{AXI_COMPANY_PROFILE.contact.email}</a></p>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">{AXI_COMPANY_PROFILE.contact.hours} Check the linked contact page for current details.</p>
          <a className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand-red hover:underline" href={AXI_COMPANY_PROFILE.contact.source} target="_blank" rel="noopener noreferrer">
            Axi Australia contact page <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Regional funding page
 * ------------------------------------------------------------------ */
export function FundingRegionPage({
  slug,
  navigate,
  setView,
  openSignUp,
  signedIn,
}: {
  slug: string;
  navigate: (path: string) => void;
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
}) {
  const region = FUNDING_REGIONS.find(r => r.key === slug) ?? FUNDING_REGIONS[0];
  const others = FUNDING_REGIONS.filter(r => r.key !== region.key);

  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label={`Deposits & withdrawals / ${region.name}`}
        title={`Funding your account in ${region.name}`}
        description={region.blurb}
        image={region.image}
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView(signedIn ? 'deposit' : 'funds')}>
          {signedIn ? 'Deposit funds' : 'See payment options'} <ArrowRight size={17} aria-hidden="true" />
        </button>
        {!signedIn && (
          <button type="button" className="home-button reference-outline" onClick={openSignUp}>
            Open an account
          </button>
        )}
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>PAYMENT OPTIONS</p>
        <h2 className="home-heading">Ways to fund your account</h2>
        <div className="section-feature-grid">
          {region.notes.map((note, i) => (
            <article key={note} className="section-feature-card reference-cut">
              <h3>Option {String(i + 1).padStart(2, '0')}</h3>
              <p>{note}</p>
            </article>
          ))}
        </div>
        <p className="section-note">
          Available methods depend on your country and are shown in your funding workspace. Every deposit and withdrawal is processed through the details issued for your request.
        </p>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>HOW IT WORKS</p>
        <h2 className="home-heading">Three steps to fund</h2>
        <div className="section-step-grid">
          {FUNDING_STEPS.map(s => (
            <article key={s.step} className="section-step-card reference-cut">
              <span className="section-step-num">{s.step}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>COUNTRIES COVERED</p>
        <h2 className="home-heading">{region.countries.length} countries in {region.name}</h2>
        <div className="market-chip-grid">
          {region.countries.map(c => <span key={c} className="market-chip">{c}</span>)}
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OTHER REGIONS</p>
        <h2 className="home-heading">Funding in other regions</h2>
        <div className="section-link-grid">
          {others.map(r => {
            const path = (FUNDING_REGION_PAGES as Record<string, { path: string }>)[r.key]?.path ?? `/funds/${r.key}`;
            return (
              <a
                key={r.key}
                className="section-link-tile reference-cut"
                data-spa="true"
                href={path}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(path); }}
              >
                <span className="section-link-tile-title">{r.name}</span>
                <span className="section-link-tile-sub">{r.countries.length} countries</span>
                <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Islamic (swap-free) account
 * ------------------------------------------------------------------ */
export function IslamicAccountPage({
  setView,
  openSignUp,
  signedIn,
  showToast,
}: {
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
}) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Accounts / Islamic"
        title="Islamic (swap-free) account"
        description="Trade with swap-free terms: no overnight interest-based swap charges on eligible instruments, on the same markets and platforms as any other account."
      >
        {!signedIn && (
          <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
            Open an account <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="home-button reference-outline" onClick={() => setView('support')}>
          Request swap-free terms
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>WHAT MAKES IT ISLAMIC</p>
        <h2 className="home-heading">Swap-free trading, explained</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {ISLAMIC_FEATURES.map(f => (
            <article key={f.title} className="section-feature-card reference-cut">
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>SIDE BY SIDE</p>
        <h2 className="home-heading">Standard vs Islamic account</h2>
        <div className="islamic-compare">
          <div className="islamic-col reference-cut">
            <h3>Standard / Pro / Elite</h3>
            <ul>
              <li>Overnight swap applied to positions held past the daily close</li>
              <li>Swap rates reflect the interest-rate differential between currencies</li>
              <li>Available on MT4, MT5 and WebTrader</li>
            </ul>
          </div>
          <div className="islamic-col reference-cut">
            <h3>Islamic (swap-free)</h3>
            <ul>
              <li>No overnight swap on eligible instruments</li>
              <li>Flat administration fee may apply on some instruments instead</li>
              <li>Available on MT4, MT5 and WebTrader</li>
            </ul>
          </div>
          <div className="islamic-col reference-cut">
            <h3>How to switch</h3>
            <ul>
              <li>Request swap-free terms from the help centre</li>
              <li>We apply the swap-free flag to your account</li>
              <li>Applies to Standard, Pro or Elite accounts</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>QUESTIONS</p>
        <h2 className="home-heading">Islamic account FAQ</h2>
        <div className="section-faq">
          {ISLAMIC_FAQS.map(f => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
        <div className="reference-actions" style={{ marginTop: '2rem' }}>
          <button type="button" className="home-button home-button-primary" onClick={() => setView('support')}>
            Contact support <ArrowRight size={17} aria-hidden="true" />
          </button>
          {!signedIn && (
            <button type="button" className="home-button reference-outline" onClick={openSignUp}>
              Open an account
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
