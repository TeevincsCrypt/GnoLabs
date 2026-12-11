# Browser checks

Playwright scripts that drive GnoLabs against a real toolchain and a local
gnodev node. They are not part of `npm test` because they need those
services running.

Prerequisites: Playwright (`npm install --no-save playwright && npx playwright install chromium`), the app running (`npm run dev`), the gno toolchain configured,
and for `deploy-local.mjs` and `import-call-showcase.mjs` a gnodev node plus
a gnokey keybase holding its funded `test1` key. `import-call-showcase.mjs`
also needs a tx-indexer following that node, and the app built with
`NEXT_PUBLIC_LOCAL_INDEXER_URL` pointing at it.

| Script | What it checks |
|---|---|
| `loop.mjs` | Escrow template → remove the buyer check → Run loop reports compile OK and `TestOnlyBuyerReleases` failing → restore → Retest reports it fixed. |
| `ai-fix.mjs` | The same with **Fix with AI**: review dialog, nothing written before Apply, invalid paths rejected, automatic retest. Needs the server started with `GROQ_BASE_URL` pointing at `ai-stub.mjs` (or a real key). |
| `deploy-local.mjs` | Deploy dialog with a test wallet that implements Adena's injected API and signs with gnokey: connect, wrong-network switch (with add-network), lint/test gate, authorization, real transaction, polling to `live`. |
| `import-call-showcase.mjs` | Import a realm from a `.zip` (package detection, left-out files, path in the signer's namespace, source kept byte for byte), deploy it, call `Add(5)` from GnoLens (authorization, real hash, decoded return value, `Called with GnoLabs` memo), call `Add(0)` and see the realm's panic reported, then find the package with its status, call and caller on the Showcase page. |
| `wallet.mjs` | The test wallet used by the deploy and call scripts: Adena's injected methods, with `DoContract` signing `/vm.m_addpkg` and `/vm.m_call` with gnokey (memo included). A transaction the node refuses before a block is returned as a failure, as Adena does. |
| `ai-stub.mjs` | Minimal OpenAI-compatible endpoint returning a fixed escrow proposal (plus one invalid path) for `ai-fix.mjs`. |

```bash
BASE_URL=http://localhost:3000 node e2e/loop.mjs
node e2e/ai-stub.mjs &      # then start the app with GROQ_API_KEY=stub GROQ_BASE_URL=http://127.0.0.1:3300
node e2e/ai-fix.mjs
GNOKEY=/opt/gno-onyx/bin/gnokey GNOKEY_HOME=~/.config/gno node e2e/deploy-local.mjs

# import → deploy → call → showcase
gnodev local -no-watch -paths gno.land/p/nt/uassert/v0 . &   # -no-watch, -paths: avoid reloads that reset the chain under the indexer
tx-indexer start -remote http://127.0.0.1:26657 -listen-address 127.0.0.1:8546 &
NEXT_PUBLIC_LOCAL_INDEXER_URL=http://127.0.0.1:8546/graphql/query npm run build && npm start
GNOKEY=/opt/gno-onyx/bin/gnokey GNOKEY_HOME=~/.config/gno node e2e/import-call-showcase.mjs
```

The test wallet exists only in these scripts. GnoLabs itself talks to the
real Adena extension.
