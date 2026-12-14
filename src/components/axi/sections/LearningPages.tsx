import { useState, useMemo } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Clock, Search, PlayCircle, FileText } from 'lucide-react';
import PageHero from '../PageHero';
import {
  TRADING_GLOSSARY, CRYPTO_GLOSSARY, WEBINARS, EBOOKS,
  MARKET_HOLIDAYS, DIVIDEND_SCHEDULE, CONTRACT_ROLLOVERS,
} from '../../../data/sectionContent';
import { ACADEMY_PAGES, TOOL_PAGES, type AcademySlug, type ToolSlug } from '../../../config/sectionRoutes';

/* ------------------------------------------------------------------ *
 * Glossary (trading + crypto)
 * ------------------------------------------------------------------ */
export function GlossaryPage({
  kind,
  navigate,
  setView,
}: {
  kind: 'glossary' | 'crypto-glossary';
  navigate: (path: string) => void;
  setView: (view: string) => void;
}) {
  const [q, setQ] = useState('');
  const isCrypto = kind === 'crypto-glossary';
  const source = isCrypto ? CRYPTO_GLOSSARY : TRADING_GLOSSARY;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return source;
    return source.filter(t => t.term.toLowerCase().includes(needle) || t.definition.toLowerCase().includes(needle));
  }, [q, source]);

  const categories = useMemo(() => {
    const map = new Map<string, typeof source>();
    for (const t of filtered) {
      const list = map.get(t.category) ?? [];
      list.push(t);
      map.set(t.category, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Academy / Glossary"
        title={isCrypto ? 'Crypto glossary' : 'Trading glossary'}
        description={isCrypto
          ? 'The terms you will meet trading digital assets, explained in plain language.'
          : 'Every term you will meet on the platform, explained in plain language.'}
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView('academy')}>
          All courses <ArrowRight size={17} aria-hidden="true" />
        </button>
        <a
          className="home-button reference-outline"
          data-spa="true"
          href={isCrypto ? ACADEMY_PAGES.glossary.path : ACADEMY_PAGES['crypto-glossary'].path}
          onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(isCrypto ? ACADEMY_PAGES.glossary.path : ACADEMY_PAGES['crypto-glossary'].path); }}
        >
          {isCrypto ? 'Trading glossary' : 'Crypto glossary'}
        </a>
      </PageHero>

      <section className="home-shell reference-band">
        <div className="glossary-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder={`Search ${filtered.length} terms…`}
            value={q}
            onChange={e => setQ(e.target.value)}
            aria-label="Search glossary"
          />
        </div>

        {categories.map(([category, terms]) => (
          <div key={category} className="glossary-section">
            <p className="home-kicker"><span aria-hidden="true">/// </span>{category.toUpperCase()}</p>
            <div className="glossary-grid">
              {terms.map(t => (
                <article key={t.term} className="glossary-item reference-cut">
                  <span className="glossary-cat">{category}</span>
                  <h3>{t.term}</h3>
                  <p>{t.definition}</p>
                </article>
              ))}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <p className="section-note">No terms match “{q}”. Try a different word.</p>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Webinars
 * ------------------------------------------------------------------ */
export function WebinarsPage({ setView, showToast }: { setView: (view: string) => void; showToast?: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Academy / Webinars"
        title="Free trading webinars"
        description="Short, practical sessions on the things that matter most: charts, risk, leverage and how to prepare for market events."
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView('academy')}>
          Explore courses <ArrowRight size={17} aria-hidden="true" />
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>ON-DEMAND SESSIONS</p>
        <h2 className="home-heading">Watch at your own pace</h2>
        <div className="content-card-grid">
          {WEBINARS.map(w => (
            <article key={w.title} className="content-card reference-cut">
              <div className="content-card-top">
                <span className="cc-topic">{w.topic}</span>
                <span>{w.level}</span>
                <span><Clock size={12} aria-hidden="true" /> {w.length}</span>
              </div>
              <h3>{w.title}</h3>
              <p>{w.summary}</p>
              <div className="reference-actions content-card-actions">
                <button
                  type="button"
                  className="home-button home-button-primary"
                  onClick={() => showToast?.('Webinar library opens with your academy enrolment.', 'info')}
                >
                  <PlayCircle size={16} aria-hidden="true" /> Watch session
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * eBooks
 * ------------------------------------------------------------------ */
export function EbooksPage({ setView, showToast }: { setView: (view: string) => void; showToast?: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Academy / eBooks"
        title="Free trading eBooks"
        description="Downloadable guides covering everything from your first trade to advanced risk management."
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView('academy')}>
          Explore courses <ArrowRight size={17} aria-hidden="true" />
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>LIBRARY</p>
        <h2 className="home-heading">Six guides to download</h2>
        <div className="content-card-grid">
          {EBOOKS.map(b => (
            <article key={b.title} className="content-card reference-cut">
              <div className="content-card-top">
                <span className="cc-topic">{b.level}</span>
                <span>{b.pages} pages</span>
              </div>
              <h3>{b.title}</h3>
              <p>{b.subtitle}</p>
              <div className="content-card-tags">
                {b.topics.map(t => <span key={t}>{t}</span>)}
              </div>
              <div className="reference-actions content-card-actions">
                <button
                  type="button"
                  className="home-button home-button-primary"
                  onClick={() => showToast?.(`“${b.title}” will be emailed to your registered address.`, 'success')}
                >
                  <FileText size={16} aria-hidden="true" /> Send me the PDF
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Trading simulator
 * ------------------------------------------------------------------ */
export function SimulatorPage({ setView, openSignUp, signedIn }: { setView: (view: string) => void; openSignUp: () => void; signedIn: boolean }) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Tools / Simulator"
        title="Trading simulator"
        description="Practise placing trades and managing positions on the full terminal, with live prices and no risk."
      >
        <button
          type="button"
          className="home-button home-button-primary"
          onClick={() => {
            // The simulator is the demo account: land there, not on the live book.
            try { localStorage.setItem('axi_terminal_mode', 'demo'); } catch { /* ignore */ }
            setView('dashboard');
          }}
        >
          Open the simulator <ArrowRight size={17} aria-hidden="true" />
        </button>
        {!signedIn && (
          <button type="button" className="home-button reference-outline" onClick={openSignUp}>
            Open an account
          </button>
        )}
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>WHAT YOU CAN PRACTISE</p>
        <h2 className="home-heading">Learn by doing, not by reading</h2>
        <div className="section-feature-grid">
          {[
            { title: 'Order types', body: 'Market, limit, stop, stop-loss and take-profit orders on the real order ticket.' },
            { title: 'Position sizing', body: 'Work out lot sizes from your risk per trade using the built-in position size calculator.' },
            { title: 'Margin and leverage', body: 'See required margin, free margin and the effect of leverage before you commit to a live account.' },
            { title: 'Chart reading', body: 'Interactive charts with indicators and drawing tools to test ideas.' },
            { title: 'Price alerts', body: 'Set alerts on instruments and get notified when the market reaches your level.' },
            { title: 'Trade journal', body: 'Every simulated trade is logged so you can review what worked and what did not.' },
          ].map(f => (
            <article key={f.title} className="section-feature-card reference-cut">
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
        <p className="section-note">
          The simulator runs on the same terminal as the live account — switch to Demo at the top of the order ticket.
          Simulated results do not guarantee live performance.
        </p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Holidays calendar
 * ------------------------------------------------------------------ */
export function HolidaysPage() {
  const upcoming = MARKET_HOLIDAYS;
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Tools / Holidays"
        title="Market holidays calendar"
        description="Plan around exchange closures. This is the schedule of upcoming market holidays and early closes."
      />

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>UPCOMING CLOSURES</p>
        <h2 className="home-heading">{upcoming.length} dates to note</h2>
        <div className="section-table-wrap reference-cut">
          <table className="section-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Holiday</th>
                <th scope="col">Market</th>
                <th scope="col" className="st-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {upcoming.map(h => (
                <tr key={h.date + h.name}>
                  <td className="st-mono">{h.date}</td>
                  <td className="st-strong">{h.name}</td>
                  <td>{h.market}</td>
                  <td className="st-right st-mono">{h.impact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="section-note">
          Dates are indicative and may change; exchange schedules are set by the venues themselves. Check the terminal for the current session times.
        </p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Dividend forecast schedule
 * ------------------------------------------------------------------ */
export function DividendsPage() {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Tools / Dividends"
        title="Dividend forecast schedule"
        description="Expected ex-dividend dates for share CFDs. A dividend adjustment is credited or debited to share CFD positions around the ex-date."
      />

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>UPCOMING EX-DATES</p>
        <h2 className="home-heading">{DIVIDEND_SCHEDULE.length} share CFDs with scheduled dividends</h2>
        <div className="section-table-wrap reference-cut">
          <table className="section-table">
            <thead>
              <tr>
                <th scope="col">Symbol</th>
                <th scope="col">Company</th>
                <th scope="col">Ex-date</th>
                <th scope="col">Pay date</th>
                <th scope="col" className="st-right">Currency</th>
              </tr>
            </thead>
            <tbody>
              {DIVIDEND_SCHEDULE.map(d => (
                <tr key={d.symbol}>
                  <td className="st-strong">{d.symbol}</td>
                  <td>{d.company}</td>
                  <td className="st-mono">{d.exDate}</td>
                  <td className="st-mono">{d.payDate}</td>
                  <td className="st-right st-mono">{d.currency}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="section-note">
          Forecast dates are estimated from company guidance and may change. Dividend adjustments on share CFDs reflect the price drop on the ex-date.
        </p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Contract rollovers
 * ------------------------------------------------------------------ */
export function RolloversPage() {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Tools / Rollovers"
        title="Futures contract rollovers"
        description="When a futures-based CFD contract expires, open positions are rolled to the next contract. Here are the scheduled roll dates."
      />

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>ROLL SCHEDULE</p>
        <h2 className="home-heading">{CONTRACT_ROLLOVERS.length} contracts rolling</h2>
        <div className="section-table-wrap reference-cut">
          <table className="section-table">
            <thead>
              <tr>
                <th scope="col">Symbol</th>
                <th scope="col">Contract</th>
                <th scope="col">Roll date</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {CONTRACT_ROLLOVERS.map(r => (
                <tr key={r.symbol + r.rollDate}>
                  <td className="st-strong">{r.symbol}</td>
                  <td>{r.contract}</td>
                  <td className="st-mono">{r.rollDate}</td>
                  <td>{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="section-note">
          Rolling a position can result in a small adjustment reflecting the price difference between the expiring and next contract.
        </p>
      </section>
    </div>
  );
}
