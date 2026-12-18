# Cryptocurrency brand icons

The SVGs in this folder are the colour marks from the CC0 1.0 Universal
"cryptocurrency-icons" set (github.com/atomiclabs/cryptocurrency-icons,
npm package `cryptocurrency-icons@0.18.1`), used to represent each coin with
its real ticker mark on the funding pages.

`ton.svg` is drawn locally in the same circular style because that set has no
Toncoin entry.

`src/data/cryptoAssets.ts` is the resolver that maps an administrator's
free-text coin label (e.g. "BITCOIN", "SOLA NA", "BNB CHAIN") to its canonical
ticker and the icon in this folder.

The additional market-directory marks (APT, AAVE, ALGO, ARB, FIL, GRT, HBAR,
ICP, IMX, LDO, NEAR, OP, PEPE, RENDER/RNDR, SEI, SHIB, STX and SUI) are
branded SVGs from `@web3icons/core@4.0.62`, licensed under MIT. The RENDER
instrument uses the project's RNDR mark. POL uses the canonical POL vector from
that package (MATIC remains only an alias). INJ uses the official blue-disc
vector from `react-web3-icons`; its MIT license and source URL are recorded in
`LICENSE-INJ.txt`. The expanded catalogue also uses AXS, FTM, IOTA, KAVA and
RUNE from that package; see `LICENSE-WEB3ICONS.txt`.

The additional USDT, USDC, DAI, CRV, SUSHI, MKR, SNX, SAND, MANA, VET, EOS,
NEO, XTZ, ONE, HOT, CHZ, ENJ, BAT, ZIL, WAVES and KSM marks are from the same
CC0 cryptocurrency-icons package; see `LICENSE-CC0.txt`. No user-facing data or
market prices are bundled in these artwork assets.
