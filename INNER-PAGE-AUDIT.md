# Inner-Page Audit — AxiTrades (vs. design sheets 1–3)

Branch: `arena/be943829-axitradescomplete` · Base: `b665959` (main)
Direction approved: **Sheet 1/3 dark + crimson** · **Homepage is frozen** (design source of truth)

## Ground rules
1. **HomeView is not modified.** Its design language (near-black, crimson `#E3000F`, display type, header/footer) is applied TO inner pages.
2. Color roles stay reference-locked: marketing CTAs red `#E3000F`; portal actions yellow `#FDD758`; footer stays the six-category axi.com footer.
3. Existing test contracts must stay green (login fields, footer links, nav drill-down, US500/USOUSD, gates).
4. No fake data on any page (rules from the integrity pass remain binding).

## Page-by-page audit

| # | Page (route) | Current state (verified) | Sheet pattern to adopt | Gap | Change | Effort | Priority |
|---|---|---|---|---|---|---|---|
| 1 | Markets (`markets`) | 1730-line **trading terminal only** — no marketing overview | Sheet 1 #2 / Sheet 3: hero "Trade Global Markets", category cards (Forex/Indices/Commodities/Shares/Crypto/**ETFs**), live list with sparklines | No markets *landing* — nav jumps straight to terminal | Add overview section (hero + category cards + live instrument list w/ sparklines from real quotes) above/alongside terminal, or as default tab | **L** | **P1** |
| 2 | Trading Accounts (`accounts`) | 2261-line page incl. signup wizard; tiers exist but presentation mixed | Sheet 1 #3 / Sheet 3: tabbed tiers Standard/Premium/Elite (0.9/0.6/0.0 pips, min deposit), check-list features, benefits row, "Trade with confidence" band | Tier cards not in sheet's clean tab/card pattern | Restructure tier section to tabbed cards + benefits row; keep wizard as-is | **M** | **P1** |
| 3 | Trading Platforms (`platforms`) | **Only 52 lines** — launcher cards + honest production note | Sheet 1 #4 / Sheet 3: hero, MT4/MT5/WebTrader feature cards, "Multiple Devices. One Account." band, device imagery | Page is a stub vs. rich sheet layout | Rebuild as full page: hero + 3 feature cards + multi-device band + CTA; keep honest no-simulated-execution note | **M** | **P1** |
| 4 | Trading Tools (`tools`) | 1489-line mega page (calendar, calculators, sentiment, copy-trader filters…) | Sheet 1 #5: 4-icon grid (Autochartist, Calendar, Calculators, VPS) + "Make informed decisions" chart card | Tools buried in dense layout; sheet's grid not used | Restructure intro into icon grid + featured cards; keep all working widgets | **M** | **P1** |
| 5 | Copy Trading | `CopyTradingView` 75-line wrapper + copy UI inside Tools | Sheet 1 #6 / Sheet 3: hero trader card (+248.7%), Top Trader Performance cards w/ Copy buttons, 1-2-3 How It Works, "Learn. Earn. Grow." band | Landing presentation thin; real leaderboard data exists (`/api/leaderboard`) | Build proper landing: hero + real top-trader cards (empty state honest) + How-It-Works strip | **M** | **P2** |
| 6 | Funding (`funds`, `deposit`) | 1915-line funds center; deposit = Step 1 of 2 wizard (already reference-aligned) | Sheet 1 #10 / Sheet 3: Deposit/Withdraw/History tabs, method cards with **Instant / 1-3 days badges**, VISA/MC/Neteller/Skrill marks, phone "Deposit Successful" visual | Method presentation lacks badge/logo polish | Restyle method selection w/ badges + brand marks (PaymentMethodLogo exists); tabs already present | **S** | **P2** |
| 7 | Client Dashboard (`dashboard`) | 1527-line trading workspace (masthead, chart, positions) | Sheet 1 #11 / Sheet 3: stat cards (Balance / P/L / Equity), equity chart w/ 1D–1Y ranges, Recent Activity list | Stats embedded in masthead, not sheet's card row | Add stat-card row + range selector above workspace; keep terminal below | **M** | **P2** |
| 8 | Login (`login`) | 193-line flat white card (contract: `Email address *`, `Password *`, `Login`, Google) | Sheet 3: split card — dark left "Trade Smarter. Grow Faster." + checkmarks, form right | No brand panel; fields contract must not change | Add dark left brand panel w/ value props; keep right-side form markup/contracts untouched | **S** | **P2** |
| 9 | Support (`support`) | 512-line: ticket form (real `/api/support/tickets`), FAQs, voice dictation | Sheet 1 #15 / Sheet 3: Live Chat / Email / Call Us **card row** + hero + form | Contact channels not surfaced as cards | Add channel card row (Live Chat→Tawk.to, Email, Call) above existing form/FAQ | **S** | **P2** |
| 10 | Academy (`academy`) | 257-line: 3 courses, video player, knowledge check | Sheet 1 #8 / Sheet 3: tabs Academy/Articles/Videos/eBooks + article cards (Beginner's Guide, Risk Mgmt, Technical Analysis) | No tab structure / article grid | Add tabs + article-card grid (content can be real evergreen copy); keep courses/video | **M** | **P3** |
| 11 | Economic Calendar (`economic_calendar`) | 515-line, has Actual/Forecast/Previous + impact badges | Sheet 1 #14: Today/Tomorrow/This Week/Next Week tabs, currency/time table | Date-range tabs + styling polish | Add range tabs, align dark+crimson table styling | **S** | **P3** |
| 12 | Fees & Charges | ❌ **no route** | Sheet 1 #7 / Sheet 3: hero "Transparent Fees", tabs Spreads/Commissions/Swaps/Other Fees, instrument table, "No hidden charges" note | Page missing entirely | **New `fees` page**: tabbed table from canonical instruments (marketing-typical spreads, honest wording), linked from footer Trading + tools | **M** | **P3** |
| 13 | Getting Started | ❌ **no route** | Sheet 1 #9: "3 Simple Steps" — Open Account → Verify Identity → Fund Account | Page missing | **New `getting_started` page**: 3-step strip w/ real links (signup → KYC → deposit), consistent chrome | **S** | **P3** |
| 14 | About (`about`) | 332-line, regulatory/compliance focus | Sheet 2: brand story + "Built by traders" hero | Keep (compliance content is reference-valuable); light hero restyle only | **S** | **P3** |
| 15 | Markets terminal extras / Alerts / Send / Swap | Working, gated, honest | — | No change needed (integrity pass) | None | — | — |
| 16 | Homepage (`home`) | Current design | Sheets re-imagine it | **FROZEN — no changes** | None | — | — |

## Out of scope (not in sheets)
Blog, Legal, Partners, Promotions, Forex VPS, Axi Select, Admin — keep current design; they already follow the brand system.

## Proposed implementation order (for approval)
1. **P1 core product:** Platforms rebuild (stub → full) → Accounts tiers → Tools grid → Markets overview
2. **P2 portal:** Login split-card → Support channel cards → Funding badges → Dashboard stat cards → Copy Trading landing
3. **P3 content + new:** Fees page (new) → Getting Started (new) → Academy tabs → Economic Calendar polish → About hero

Each step: implement → `tsc` + vitest + build → visual check against sheet panel → next.
