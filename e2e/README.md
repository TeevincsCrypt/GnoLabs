# Browser checks

Playwright scripts that drive GnoStudio against a real toolchain and a local
gnodev node. They are not part of `npm test` because they need those
services running.

Prerequisites: Playwright (`npm install --no-save playwright && npx playwright install chromium`), the app running (`npm run dev`), the gno toolchain configured,
and for `deploy-local.mjs` a gnodev node plus a gnokey keybase holding its
funded `test1` key.

| Script | What it checks |
|---|---|
| `loop.mjs` | Escrow template → remove the buyer check → Run loop reports compile OK and `TestOnlyBuyerReleases` failing → restore → Retest reports it fixed. |
| `ai-fix.mjs` | The same with **Fix with AI**: review dialog, nothing written before Apply, invalid paths rejected, automatic retest. Needs the server started with `GROQ_BASE_URL` pointing at `ai-stub.mjs` (or a real key). |
| `deploy-local.mjs` | Deploy dialog with a test wallet that implements Adena's injected API and signs with gnokey: connect, wrong-network switch (with add-network), lint/test gate, authorization, real transaction, polling to `live`. |
| `ai-stub.mjs` | Minimal OpenAI-compatible endpoint returning a fixed escrow proposal (plus one invalid path) for `ai-fix.mjs`. |

```bash
BASE_URL=http://localhost:3000 node e2e/loop.mjs
node e2e/ai-stub.mjs &      # then start the app with GROQ_API_KEY=stub GROQ_BASE_URL=http://127.0.0.1:3300
node e2e/ai-fix.mjs
GNOKEY=/opt/gno-onyx/bin/gnokey GNOKEY_HOME=~/.config/gno node e2e/deploy-local.mjs
```

The test wallet exists only in these scripts. GnoStudio itself talks to the
real Adena extension.
