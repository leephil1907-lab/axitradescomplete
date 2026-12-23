# AxiTrades translation coverage audit

The language selector and DOM observer do not prove that every route is translated. This repository now includes a source-level inventory so missing coverage can be measured rather than estimated.

Run:

```sh
npm run i18n:audit
```

The audit parses the React/TypeScript source with the TypeScript compiler API and inventories visible JSX text, literal JSX attributes, and literal strings embedded in JSX expressions. It compares exact source strings with the local `CURATED_TRANSLATIONS` dictionaries and writes `reports/i18n-source-inventory.json`.

Important limits:

- This is a static-source audit, not proof of runtime/browser coverage.
- Computed labels, API responses, validation messages created outside JSX, and content loaded from the database require separate review.
- Phrase-level substitutions are not counted as complete exact translations.
- Customer names, account data, balances, transaction values, and other runtime user data are not collected or translated.
- No translation provider is called; source text stays in the repository.

Use `npm run i18n:audit -- --strict` locally to make any unmatched extracted strings fail the command. The strict mode is intentionally not wired into the main build yet because the current dictionaries are incomplete; enabling it before completing the dictionaries would break production CI.
