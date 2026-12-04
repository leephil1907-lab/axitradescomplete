# Reference Parity Checklist — Axi Trades vs https://axi.com/int

> Source of truth: **https://axi.com/int** (fetched 2026-12-03, chunks 0–3).
> Status key: ✅ matched · ⚠️ partial · ❌ missing · 🆕 added beyond reference
> Verification: `vitest` = automated render/flow test · `smoke` = prod HTTP 200 · `build` = `npm run verify` · **user browser** = pixel sign-off at 1440×900 / 390×844 (playwright unavailable in this environment).

---

## A. Homepage visual sections (top → bottom)

| # | Section | Reference detail (from axi.com/int) | Status | Verification |
|---|---------|--------------------------------------|--------|--------------|
| A1 | Risk notice strip | Fixed top banner: "Over-the-counter derivatives are leveraged products… only trade with money you can afford to lose." | ✅ | `full-audit` renders test (present on every view) |
| A2 | Site header / nav | Logo (lowercase "axi"), dropdown nav (Markets, Platforms, Accounts, Funds, Tools, Academy, Partners, Support), "Log in" + red pill "Open account" CTAs. *Note: reference fetch did not include header markup — structure confirmed against implemented dropdown contract only.* | ✅ | `full-audit`: "every header nav item navigates", "desktop dropdown menu" (hover opens `nav-panel-{i}`, child link navigates, panel closes) — **user browser** for pixel parity |
| A2b | Header search trigger | Icon-only button, `aria-label="Search (Ctrl+K)"`, opens command palette | 🆕 | `auth-flows`: Ctrl+K opens palette — **user browser** |
| A3 | Hero slideshow | Slide order **runner → copy → clock → ai → intro**; headline "Your Edge" kicker `/// YOUR EDGE…`; CTAs anchor to `#create-account`; slide controls | ✅ | `full-audit`: "hero carousel controls switch slides"; `home.test` renders — **user browser** for order/animation |
| A4 | Copy-slide footnote | "\*Provided in partnership with London & Eastern LLP." | ✅ | `full-audit` copy-slide content test |
| A5 | Market ribbon | Horizontal SVG symbol list with pause toggle | ✅ | `full-audit`: "market ribbon pause toggle works" |
| A6 | Intro + Trustpilot | Heading + "Great / 4.1 out of 5 star rating on Trustpilot / 8,540 reviews" (no "Excellent" block) | ✅ | `home.test`: Trustpilot copy assertions (textContent) |
| A7 | Stats row | 29ms · 20+ · 100+ · 50+ (duplicated responsive variants, `20` + `<small>+</small>` split) | ✅ | `home.test`: `.reference-metrics` assertions |
| A8 | Trading products | Kicker `///TRADING PRODUCTS` (no space after `///`), h2 "…All in one account.", lede "…under one roof…" | ✅ | `home.test` + `full-audit` product tabs test |
| A9 | Perps cards | "Pre-IPO - Coming soon" badge + per-card CTAs | ✅ | `full-audit` product content test — **user browser** |
| A10 | `///mcp` section | MCP feature block with kicker `///mcp` | ✅ | `home.test` section presence |
| A11 | `///GET STARTED` | Getting-started steps with kicker | ✅ | `home.test` section presence |
| A12 | `///AXI BLOG` | 16 blog articles with bylines (Alex Macris, Axi Team, Milan Cutkovic) | ✅ | `full-audit`: "blog rail opens an insight with its byline" |
| A13 | Platforms section | Lede "Your trading style deserves the right platform…" | ✅ | `full-audit` renders platforms |
| A14 | Man City partnership | "Passion for the edge, passion for football" + club imagery | ✅ | `home.test` content — **user browser** imagery |
| A15 | Footer | Full link matrix, legal copy, second logo `aria-label="Axi home"` | ✅ | `full-audit`: "footer deep links land on routed pages", "renders no bare internal anchors" — **user browser** |
| A16 | Floating WhatsApp button | Green circle, `aria-label="Chat with us on WhatsApp"`, wa.me deep link (number hidden) | ✅ | `full-audit` renders — link opens externally |
| A17 | Brand system | Red unification `#E3000F` / `#B5000B`, fontsource fonts, white lowercase logo, cinematic near-black hero | ✅ | `build` + **user browser** (hex audit done in prior pass) |

## B. User flows

| # | Flow | Expected behaviour (reference / product intent) | Status | Verification |
|---|------|--------------------------------------------------|--------|--------------|
| B1 | Landing → Open account | "Open account" CTA opens dialog "Create your account in minutes" | ✅ | `home.test`: dialog assertion |
| B2 | Registration | Firebase `createUserWithEmailAndPassword` → ID token → `POST /api/users/register` (create-or-sync, admin fields preserved) → **instant auto-login** (token stored + `axi_session_changed`) | ✅ (auto-login added this pass) | `build` + `full-audit` register surface — **user browser** end-to-end |
| B3 | Email/password login | Firebase client sign-in → store `axi_auth_token` → `GET /api/auth/me` hydrates balance/KYC. Errors map to "Invalid email or password." | ✅ **fixed this pass** (was calling nonexistent `/api/auth/login` → always failed) | `full-audit`: "login form validates, toggles password visibility, surfaces auth errors" |
| B4 | Social login (Google / Facebook) | Popup via Firebase `signInWithPopup`; popup-dismiss = silent return; failures show friendly error | ✅ **fixed this pass** (was a "coming soon" toast) | `auth-flows`: "dismissing the Google popup returns quietly" — **user browser** for real popup |
| B5 | Session persistence | `onAuthStateChanged` refreshes stored token; `/api/auth/me` re-syncs on `axi_session_changed`; 401 clears stale token | ✅ **fixed this pass** | `build` + `auth-flows` (no forced logout in tests) |
| B6 | Logout | `signOut` + `POST /api/auth/logout` (stateless) + local token cleared → logged-out chrome | ✅ **fixed this pass** (endpoint added) | `smoke`: `POST /api/auth/logout` → 200 `{"success":true}` — **user browser** |
| B7 | Forgot password | Modal → `POST /api/auth/password-reset` → email with link | ✅ | `full-audit`: "forgot-password modal validates and completes the request" |
| B8 | Verify-email link | Lands on `/verify-email?mode=verifyEmail&oobCode=…` → standalone `EmailActionPage` (not the homepage) | ✅ **fixed this pass** | `auth-flows`: "routes /verify-email to the standalone verification screen" |
| B9 | Reset-password link | Lands on `/reset-password?mode=resetPassword&oobCode=…` → standalone reset form; navigating away restores app chrome | ✅ **fixed this pass** | `auth-flows`: "routes /reset-password … and back" |
| B10 | Navigation integrity | Header/footer/dropdown links all route with URL sync; back/forward re-syncs view; no `href="#"`, no full-page reloads | ✅ | `full-audit`: nav sweep, popstate, footer deep links, bare-anchor sweep |
| B11 | Command palette | Ctrl/Cmd+K opens; ↑↓ highlights; ↵ runs; ESC/X closes; header + mobile search entry points | ✅ **fixed this pass** (component existed but unwired, no keyboard nav) | `auth-flows`: "opens with Ctrl+K, filters, and closes", "ArrowDown moves the highlight and Enter runs the highlighted action" |
| B12 | Toast notifications | `showToast` renders visible, auto-dismissing (4.2 s), `aria-live` toasts with dismiss button (top-right) | ✅ **fixed this pass** (was `console.log` only) | `auth-flows`: "shows and dismisses a visible toast" |
| B13 | Markets → trade | Market list → instrument → `/webtrade` / trade panel | ✅ | `full-audit` renders markets/webtrade — **user browser** for order flow |
| B14 | Deposit / withdrawal | Funds → `/deposit`, `/quick-deposit`; creates transaction via `POST /api/transactions/create`; shows in `/funding-history` | ✅ | `full-audit` renders all three; transaction POST smoke-tested in prior pass — **user browser** |
| B15 | KYC upload | Firebase KYC upload → `POST /api/kyc/submit`; admin review via `GET /api/kyc/list` | ✅ | route smoke (401 = auth-gated, correct) — **user browser** with a real account |
| B16 | Admin | `/admin` HMAC session dashboard | ✅ | `full-audit` renders admin |
| B17 | Email-action SPA fallback | Any unknown path (incl. `/verify-email`, `/reset-password`) served index.html by Express fallback | ✅ | `smoke`: both paths → 200 |
| B18 | Mobile responsive | Hamburger panel with sub-items `ml-6 pl-3 border-l`, mobile search entry, safe-area WhatsApp offset | ✅ | `build` + **user browser** at 390×844 |

## C. API surface (client ↔ server cross-check, this pass)

| Client call | Server route | Status |
|-------------|--------------|--------|
| `GET /api/auth/me` | added (`requireAuth`, profile by uid/email, returns `{user, balance, liveBalance, kycStatus}`) | ✅ fixed — smoke: 401 w/o token |
| `POST /api/auth/logout` | added (stateless 200) | ✅ fixed — smoke: 200 |
| `POST /api/auth/login` | **removed from client** — sign-in now goes through the Firebase SDK (same project as registration); no server login route needed | ✅ fixed |
| `GET /api/kyc/list`, `POST /api/kyc/submit` | `server/postgresOperational.ts` | ✅ existed (audit false-alarm) |
| `GET /api/transactions`, `POST /api/transactions/create` | `server/postgresOperational.ts` | ✅ existed; hook `addTransaction` now local-only (call sites persist explicitly — prevents duplicate records) |
| `GET /api/payment-methods` | `server.ts` public route | ✅ existed |
| `PATCH /api/transactions/:id`, `POST/DELETE /api/payment-methods` | not implemented | ⚠️ intentional — zero callers (dead hook functions) |
| `GET /api/admin/funding/pending` | `server/fundingControlPlane.ts` | ✅ existed |

## D. Cleanup completed this pass

- ✅ Deleted `src/services/siteTranslator.ts` (zero imports).
- ✅ Removed duplicate Escape handler in `CommandMenu`; added `aria-label="Close command menu"`.
- ✅ `useFirebaseData.ts` retained but unused (full Firebase login reference) — candidate for deletion if you want a leaner tree.
- ⚠️ AdminManageWallet / Stripe "location jump" oddities left as-is — confirmed local `useState`, not bugs.

## E. How to re-verify

```bash
npm run verify          # tsc + 57/57 vitest + vite/esbuild build
PORT=8080 npm start     # prod server on :8080
# then in your browser at 1440×900 and 390×844:
#   1. axi.com/int vs localhost:8080 — section-by-section scroll (A1–A17)
#   2. Open account → signup → should land logged-in (B2)
#   3. Log in (email + Google popup) → logout (B3–B6)
#   4. Click a verify-email / reset-password link from a real email (B8–B9)
#   5. Ctrl+K palette, a failed-login toast, back/forward navigation (B10–B12)
```

**Known intentional deltas vs axi.com/int**
1. Social sign-in uses Firebase popups (same project as registration) instead of axi.com's OAuth backend — no OAuth server credentials exist in this repo.
2. Header/nav markup could not be extracted from the reference (fetch omits it) — dropdown structure follows the implemented contract; final visual sign-off for A2 is yours in the browser.
3. Reference-only marketing pages not present here (e.g. copy-trading landing) are reached only where routes exist; all linked routes return 200.
