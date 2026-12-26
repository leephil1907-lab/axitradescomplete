import { ArrowRight, BarChart3, Lock, MessageSquare, ShieldCheck } from 'lucide-react';
import PageHero from '../PageHero';
import aiArt from '../../../assets/images/axi_ai_signals_1784835914680.jpg';

const CAPABILITIES = [
  {
    icon: MessageSquare,
    title: 'Ask in plain language',
    body: 'Ask questions about the markets and your portfolio, and explore analysis conversationally instead of digging through screens.',
  },
  {
    icon: BarChart3,
    title: 'Live prices and positions',
    body: 'Check live prices, view your open positions and account status on your connected MT5 account — answers grounded in your real account data.',
  },
  {
    icon: ShieldCheck,
    title: 'Execution stays gated',
    body: 'Any trade action proposed through AI stays behind the same confirmation gates as AI Trader. Nothing executes until you review and confirm it.',
  },
  {
    icon: Lock,
    title: 'Your MT password stays yours',
    body: 'Never enter your MetaTrader password on AxiTrades. You sign in only inside MetaTrader with your broker-issued numeric login and trading password.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Open your MT5 session',
    body: 'Start the partner-broker MT5 terminal and sign in inside MetaTrader with your broker-issued login.',
  },
  {
    step: '02',
    title: 'Link your account',
    body: 'Connect your MT5 account through the Axi AI Trader tools so live data and positions can be shared with your AI assistant.',
  },
  {
    step: '03',
    title: 'Ask, review, confirm',
    body: 'Check prices and positions by asking questions. Review every proposed action before anything is executed.',
  },
];

export default function McpPage({
  setView,
  openSignUp,
  signedIn,
}: {
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
}) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Trading platforms / MCP"
        title="Your MT5 account, connected to Claude"
        description="Connect your MT5 account directly to Claude through the Axi MCP integration. Check live prices, view your positions, and manage trades through our AI integration — with confirmation gates on every action."
        image={aiArt}
      >
        {!signedIn && (
          <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
            Open an account <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="home-button reference-outline" onClick={() => setView('mt5')}>
          Open MT5 session
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>WHAT YOU CAN DO</p>
        <h2 className="home-heading">Ask questions. See your account. Trade with confirmation.</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {CAPABILITIES.map(c => (
            <article key={c.title} className="section-feature-card reference-cut">
              <c.icon size={18} aria-hidden="true" />
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>HOW IT WORKS</p>
        <h2 className="home-heading">Connect in three steps</h2>
        <div className="section-step-grid">
          {STEPS.map(s => (
            <article key={s.step} className="section-step-card reference-cut">
              <span className="section-step-num">{s.step}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
        <p className="section-note">
          <ShieldCheck size={14} aria-hidden="true" />
          AI can be wrong. Review every proposed action, understand the risks before you confirm, and never share your MetaTrader password with any assistant or website.
        </p>
      </section>

      <section className="home-shell reference-band">
        <div className="section-cta-band reference-cut">
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>GET STARTED</p>
            <h2 className="home-heading">Trade your edge with AI by your side</h2>
            <p className="reference-lede">Open the MT5 session, link your account in AI Trader, and start asking questions about your live positions.</p>
          </div>
          <div className="reference-actions">
            <button type="button" className="home-button home-button-primary" onClick={() => setView('mt5')}>
              Open MT5 session <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="home-button reference-outline" onClick={() => setView('bot')}>
              Open AI Trader
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
