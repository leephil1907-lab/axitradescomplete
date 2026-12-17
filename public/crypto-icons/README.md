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
instrument uses the project's RNDR mark. No user-facing data or market prices
are bundled in these artwork assets.
