# Development

```bash
npm install
npm run dev               # http://localhost:3000 (use localhost, not 127.0.0.1)
npm run typecheck         # tsc --noEmit
npm test                  # vitest: parsers, analyzer, tx decoding
npm run lint              # eslint
npm run verify:templates  # gno fmt/lint/test over every template (needs GNO_BIN)
npm run build             # production build
```

Browser checks of the loop, the AI fix flow and the deploy dialog live in
`e2e/` (see `e2e/README.md`); they need the toolchain and a local gnodev.

This project uses Next.js 16 with `cacheComponents` enabled. Read the guides
in `node_modules/next/dist/docs/` before changing routing or data fetching.
In particular:

- client components that read `usePathname`, `useSearchParams` or route
  `params` must render inside `<Suspense>`;
- route handlers that do not read the request call `connection()` so they
  are not prerendered.

## Generated files

`npm run gen` (run automatically before dev, build, test and typecheck):

- `src/lib/templates/generated.ts` from `templates/*` and
  `templates/manifest.json`;
- `src/lib/gno/onyx-packages.generated.ts` from
  `toolchain/onyx-genesis-packages.txt`.

`scripts/copy-monaco.mjs` copies Monaco to `public/monaco/vs`.

## Adding a template

1. Create `templates/<id>/` with `gnomod.toml` (module
   `gno.land/r/gnostudio/<id>`), the code, tests and a README.
2. Add an entry to `templates/manifest.json`.
3. `GNO_BIN=… GNOROOT=… npm run verify:templates` must pass.

## Adding a security rule

Rules live in `src/lib/analyzer/rules.ts`. Each has an ID, title, severity, a
reference into the Gno security guide and a `run(ctx, report)` function over
the scanned files. Add a vulnerable and a safe case to
`tests/analyzer.test.ts`; a rule without a negative test is not accepted.

## Working against a local chain

```bash
cd templates/counter
GNOROOT=/opt/gno-onyx/gnoroot gnodev local .
```

Choose *Local gnodev* in the network menu. gnodev funds the well-known
`test1` account (`g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5`); import it into
gnokey with `gnokey add -recover test1` and the public mnemonic from gnodev's
documentation, and use it only locally. To produce a transaction for the
Debugger:

```bash
gnokey maketx call -pkgpath gno.land/r/gnostudio/counter -func Decrement \
  -gas-fee 1000000ugnot -gas-wanted 5000000 -simulate skip -broadcast \
  -chainid dev -remote http://127.0.0.1:26657 test1
```

`-simulate skip` makes gnokey broadcast a transaction its simulation says
will fail, which is what you want when testing failure analysis.

## Code rules

- Never show a value that was not measured. If a query fails, show the
  error; if a capability is missing, say which one.
- Server-only modules import `server-only`. Secrets are read only there.
- Every user-facing product name goes through `BRAND` (`src/lib/brand.ts`).
- AI output that changes files goes through the review dialog.
