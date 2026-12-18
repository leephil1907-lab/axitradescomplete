import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { useSiteCMS, DEFAULT_CMS } from '../../hooks/useSiteCMS';
import runner from '../../assets/axi-official/campaign-runner.jpg';
import portrait from '../../assets/campaign-posters/intro.webp';
import copy from '../../assets/campaign-posters/copy.webp';
import clock from '../../assets/campaign-posters/clock.webp';
import ai from '../../assets/campaign-posters/ai.webp';

const interval = 6500;
const slides = [
  { key: 'runner', label: 'Your edge in the markets', title: 'Tight spreads.\nReal prices.\nUnmatched\nexecution.', description: 'Trade Gold, Bitcoin and Ethereum alongside forex, indices and shares from one account. Live quotes here come from the configured market-data feed, and nothing is simulated.', action: 'open-account', cta: 'Open Account', secondary: 'View all markets', destination: 'markets', image: runner },
  { key: 'copy', label: 'Axi Copy Trading', title: 'Automate.\nImitate. Copy trade.', description: 'Mirror the strategies of experienced traders in real time with the Axi Copy Trading app. Watch, learn and grow: with real results from day one. *Provided in partnership with London & Eastern LLP.', action: 'copy', cta: 'Download now', secondary: 'Learn more', destination: 'platforms', image: copy },
  { key: 'clock', label: 'TradFi perpetuals', title: 'Introducing\nTradFi\nPerpetuals', description: 'Trade perpetual futures 24/7 and go long or short on traditional financial instruments around the clock, with no expiry date or rollover fees.', action: 'open-account', cta: 'Open Account', secondary: 'Trade perps', destination: 'perpetuals', image: clock },
  { key: 'ai', label: 'Trading tools', title: 'AI tools built for\nhow you trade', description: 'Ask Axi answers your market questions and analyses your portfolio. The Axi MCP integration connects your MT5 account directly to Claude, giving you access to live data, positions, and trade execution.', action: 'tools', cta: 'Analyse my portfolio', secondary: 'Connect Claude to Axi MT5', destination: 'platforms', image: ai },
  { key: 'intro', label: 'Trade your edge', title: 'Trade your edge.', description: 'Discover markets, platforms and tools on Axi.', action: 'open-account', cta: 'Open Account', secondary: 'View all markets', destination: 'markets', image: portrait },
];

export default function HeroSlideshow({ onAction, signedIn = false }: { onAction: (actionId: string) => void; signedIn?: boolean }) {
  const { cmsContent } = useSiteCMS();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visibleTab, setVisibleTab] = useState(() => !document.hidden);
  const frame = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const inView = useInView(frame, { amount: 0.2 });
  const reduced = useReducedMotion();
  const playing = !reduced && !paused && !focused && inView && visibleTab;
  const slide = slides[index];
  const home = cmsContent.home;
  const customize = (key: 'heroTitle' | 'heroSubtitle' | 'ctaText', value: string) =>
    slide.key === 'runner' && home[key] && home[key] !== DEFAULT_CMS.home[key] ? home[key] : value;
  const move = (offset: number) => setIndex(i => (i + offset + slides.length) % slides.length);

  useEffect(() => {
    const sync = () => setVisibleTab(!document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex(i => (i + 1) % slides.length), interval);
    return () => window.clearTimeout(timer);
  }, [playing, index]);

  return (
    <section ref={frame} aria-label="Featured campaigns" aria-roledescription="carousel" className="reference-campaign" data-campaign={slide.key} data-motion="cinematic"
      onFocusCapture={e => setFocused(e.target.matches(':focus-visible'))} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
      onTouchStart={e => { const finger = e.touches[0]; if (e.touches.length === 1) touch.current = { x: finger.clientX, y: finger.clientY }; }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={e => { const start = touch.current; touch.current = null; const finger = e.changedTouches[0]; if (!start || !finger) return; const x = finger.clientX - start.x; const y = finger.clientY - start.y; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) move(x < 0 ? 1 : -1); }}>
      <div className="campaign-layers" data-playing={playing} aria-hidden="true">
        {slides.map((item, i) => {
          const active = i === index;
          return <motion.div className="campaign-scene" key={item.key} data-active={active} data-scene={item.key}
            initial={reduced ? false : { opacity: 0, scale: 1.08 }}
            animate={active ? { opacity: 1, scale: reduced ? 1 : 1.04 } : { opacity: 0, scale: 1 }}
            transition={reduced ? { duration: 0 } : active
              ? { opacity: { duration: .9, ease: 'easeOut' }, scale: { duration: interval / 1000, ease: 'linear' } }
              : { duration: .8, ease: 'easeInOut' }}>
            <img src={item.image} alt="" data-art={item.key} data-parallax="0.06" fetchPriority={i === 0 ? 'high' : 'low'} />
            <span className="campaign-light" />
          </motion.div>;
        })}
      </div>
      <div className="home-shell reference-campaign-shell">
        <div className="reference-campaign-copy" aria-live={playing ? 'off' : 'polite'}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={slide.key}
              initial={reduced ? false : { opacity: 0, y: 24, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={reduced ? { opacity: 1 } : { opacity: 0, y: -16, filter: 'blur(4px)' }}
              transition={{ duration: reduced ? 0 : .55, ease: 'easeOut' }}>
              <p className="home-kicker">///{slide.label}</p>
              <h1><span className="campaign-mark" aria-hidden="true" />{customize('heroTitle', slide.title)}</h1>
              <p className="reference-lede">{customize('heroSubtitle', slide.description || '')}</p>
            </motion.div>
          </AnimatePresence>
          {slide.action && <motion.div key={`${slide.key}-actions`} className="reference-actions"
            initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : .45, delay: reduced ? 0 : .12, ease: 'easeOut' }}>
            {/* An acquisition CTA inside a live session reads as "you are logged out". */}
            {!signedIn && <button type="button" onClick={() => onAction(slide.action)} className="home-button home-button-primary">{customize('ctaText', slide.cta)}</button>}
            <button type="button" onClick={() => onAction(slide.destination)} className="home-button reference-outline">{slide.secondary}</button>
          </motion.div>}
        </div>
        <div role="group" aria-label="Choose a featured campaign" className="reference-carousel-controls"
          onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); move(e.key === 'ArrowLeft' ? -1 : 1); } }}>
          {slides.map((item, i) => <button type="button" key={item.key} onClick={() => setIndex(i)} aria-label={`${i + 1}. ${item.label}`} aria-pressed={index === i}>0{i + 1}{index === i && playing && <motion.span aria-hidden="true" className="campaign-progress" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: interval / 1000, ease: 'linear' }} />}</button>)}
          {!reduced && <button type="button" aria-label={paused ? 'Resume campaign autoplay' : 'Pause campaign autoplay'} onClick={() => setPaused(p => !p)}>{paused ? <Play size={15} /> : <Pause size={15} />}</button>}
        </div>
      </div>
    </section>
  );
}
