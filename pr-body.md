## What this fixes

Follow-up to a customer report (screenshot): on the MT5 session page the customer saw only the demo terminal and no live login or activation code. Investigation confirmed the in-browser terminal is the free MetaQuotes demo until partner-broker servers are configured in Render, and that no MT activation-code email flow exists by design — MT4/MT5 logins are issued by the partner broker at account activation. This PR makes the site honest about that, fixes a mixed-language UI bug, and repairs a dark-mode readability defect.

## Changes

**MT4/MT5 session pages are now mode-aware (`MetaTraderTerminalPanel`, `MT5Session`, `MT4Session`)**
- The terminal panel reports its resolved widget mode (`demo` / `partner` / `custom`) via a new `onModeChange` callback.
- Demo mode (no partner server configured): copy now says the browser terminal is a free MetaQuotes practice demo, the live login is issued at partner-broker activation, and **no activation code is emailed by AxiTrades** — instead of promising issued-credential sign-in.
- Partner/custom mode: existing issued-login copy, unchanged.

**Sub-account modal (`AccountsView`)**
- Amber notice at the top of the form: live creation is not available online yet, the MT login comes via the partner broker at activation, no activation code is emailed, contact support.
- Submit toast now directs to support instead of implying a request was started.

**Complete i18n for these flows (`pageTranslations.ts`)**
- New `mtAccountCopy` dictionary with full translations (fr, es, de, pt, ar, zh-CN, ja, it) for the MT session and sub-account modal strings. Previously only the "Cancel → Annuler" fragment translated, leaving the customer's modal in mixed French/English.

**Design audit fixes**
- **FundsView dark mode:** the funding workspace used literal hex utilities (`text-[#131315]`, `border-[#DCDCE0]`, …) that the existing `.dark` remaps (slate-only) could not see — near-black text on near-black panels. `src/index.css` now maps each authored hex token to its dark counterpart under `.dark .funds-workspace` / `.axi-content`.
- **Stripe button:** replaced the off-palette yellow `#FCD758` with the monochrome `#131315` treatment used by the rest of the funding portal.
- **AiTraderPanel:** renders a loading skeleton instead of a blank gap while the account state loads.
- **Vite:** `server.allowedHosts: ['.e2b.app']` so the Arena preview host is accepted by the dev server.

**Tests**
- `metatrader-session.test.tsx`: existing partner-mode test now awaits the async mode flip; new demo-mode case asserts the demo-honest copy and that no issued-login promise is shown.

## Verification

`npm run verify` — type-check clean, **66 test files / 625 tests PASS** (one new demo-mode case), production build PASS.

## Operator note (unchanged)

Live MT activation still requires partner-broker servers configured in Render (`VITE_MT5_SERVERS` / terminal-config env). If signup/password-reset emails also never arrive, check Render `SMTP_*` env — the mailer silently no-ops when unset (status endpoint `server.ts` ~line 2770).
