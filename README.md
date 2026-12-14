<p><img src="public/brand/logo.png" alt="GnoLabs logo" width="72"></p>

# GnoLabs

**Build. Test. Inspect. Deploy.** A web workspace for Gno.land developers:
write a realm, compile and test it with the real gno toolchain, review it for
security problems, deploy it to Gno.land mainnet (`gnoland-1`) or the Onyx
testnet from your wallet, and inspect it on chain, in one loop.

Live: https://gnolabs.vercel.app (Vercel, deployed from `main`).

## Gnome Tavern submission

| | |
|---|---|
| **Mainnet** (`gnoland-1`) | [`gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/poll`](https://gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/poll), deploy tx `b2541565adf52cba3b4b3390591d793d9e6c029cb957a98bdc706afc6f5d7222`, block 2,242,570, memo "Deployed with GnoLabs". Submitted to mainnet's package review (parked as inert until a GPAS approver enables it). |
| **Onyx testnet** (`onyx-1`) | [`gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/counter`](https://onyx.testnets.gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/counter), live, deploy tx `3e656666ab9e6542dba2bd749ddf245b286550a3ba597e54512491bd153ad464`, block 1,771,722, memo "Deployed with GnoLabs". |
| **Gno code** | The poll realm in [`proof-projects/poll`](proof-projects/poll) and six tested realm templates in [`templates/`](templates). |
| **App** | https://gnolabs.vercel.app |
| **DoraHacks** | https://dorahacks.io/build/54426 |

Anyone can check these: open the realm in GnoLabs' GnoLens (pick the network,
paste the path) for its status, creator, source and transactions.

> GnoLabs is an independent developer tool. It is not an official Gno.land
> or NewTendermint product. Product names are configurable
> (`NEXT_PUBLIC_PRODUCT_NAME`, `NEXT_PUBLIC_FORGE_NAME`, `NEXT_PUBLIC_LENS_NAME`) and so is the
> logo (`NEXT_PUBLIC_LOGO_URL`).

## What it does

| Area | What it does |
|---|---|
| **GnoForge** | Projects in the browser, a file tree, Monaco editor, six tested templates (Counter, Guestbook, Simple Registry, Token Registry, Escrow, Community Board), snapshots and history, zip download. Format, compile and test run `gno fmt`, `gno lint` and `gno test` on the server; results show as editor markers, a problems list and per-test results with gas. |
| **Unified loop** | Validate → format → compile → test → security → inspect → AI fix (reviewed) → retest with a test-by-test comparison → deploy → verify on chain, saved as a Markdown/JSON report of real results. |
| **AI assistant** | Groq, called from the server. Explain, improve, write tests or docs, refactor, explain errors, propose fixes, review security, explain transactions. Every file change is a diff you accept or reject. |
| **GnoLens** | Realm explorer for Onyx, mainnet and a local gnodev: package status (live / inert / absent), creator, storage, rendered page, source, functions with gnokey call commands, exported and unexported state, expression evaluation, transaction history. |
| **Debugger** | Look up a transaction by hash: status, gas, fee, decoded messages, events, error type, panic message, Gno stack and the failing source line read from chain. An optional AI explanation is kept apart from the facts. |
| **Security** | 13 static rules from the Gno security guide plus an optional AI review, labelled separately. A review aid, not an audit. |
| **Your own code** | Import an existing package as a `.zip`, a folder or loose files. GnoLabs finds the package (by `gnomod.toml`, or by its `.gno` files), lists what it leaves out, keeps your code as it is, and proposes a path in your own address namespace. |
| **Deployments** | Mainnet, Onyx and a local gnodev. Adena: connect, wrong-network detection and switching, explicit authorization, sign, then follow the package to `live`. gnokey commands for the CLI route. A record of deployments with re-check and import by hash. |
| **Calls** | Call any crossing function of a live realm from GnoLens: typed, range-checked arguments, optional coins, a fee from the chain's gas price, explicit authorization, signed in Adena (`/vm.m_call`). Shows the hash, block, gas and the decoded return value, or the realm's panic. |
| **Showcase** | Every package deployed through GnoLabs on a network, found on chain by its transaction memo, with its live status, creator, deploy transaction, and the number of successful calls and distinct callers from the indexer. Nothing on it is entered by hand. |

Nothing is simulated: results come from the gno binary, the chain's RPC and
indexer, or the AI provider, and when one of them is unavailable the UI says
so.

## Quick start

```bash
npm install
cp .env.example .env.local
toolchain/install-gno.sh /opt/gno-onyx   # gno toolchain pinned to Onyx's release
# add GNO_BIN, GNOROOT (printed by the script) and GROQ_API_KEY to .env.local
npm run dev                              # http://localhost:3000 (landing), /overview (workspace)
```

Or with Docker: `docker build -t gnolabs . && docker run -p 3000:3000 gnolabs`.

## Documentation

- [Whitepaper](docs/whitepaper.md) (also at `/whitepaper` on the site)
- [Installation](docs/installation.md): local, Docker, Vercel with a worker
- [Environment variables](docs/environment.md)
- [Architecture](docs/architecture.md)
- [Development](docs/development.md)
- [Gno project guide](docs/gno-guide.md)
- [Deploying to mainnet and Onyx](docs/deploy-onyx.md)
- [Known limitations](docs/limitations.md)
- [Evaluation of gno-mcp](docs/gno-mcp.md)
- [Demo script](docs/demo-script.md)
- [Proof of use: deploy, call, record](docs/proof.md)
- [Recording guide: build and deploy the poll realm](docs/record-proof.md)

The same documents are available in the app under **Documentation**.

## Security model

- The Groq key and the worker token stay on the server.
- The execution endpoint runs only `gno fmt`, `gno lint` and `gno test` on
  files written to a private temporary directory, without a shell, with time,
  size, output, concurrency and rate limits, and optionally behind a token.
- GnoLabs never asks for a mnemonic or private key. Deployments are signed
  in Adena after an explicit confirmation; on mainnet a second confirmation
  says that real GNOT is spent and the deployment is permanent.
- AI output never changes code until the user accepts the diff, and a
  snapshot is taken first.

## Stack

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Radix primitives,
Lucide, Monaco, Groq, Adena. Unit tests with Vitest (`npm test`); browser
checks of the loop, AI fix, deploy and import → call → showcase flows with
Playwright (`e2e/`).

## Credits

GnoLabs is built on open-source software, used under its licenses:

- [gno](https://github.com/gnolang/gno) toolchain (`gno fmt`, `gno lint`, `gno test`), run unmodified by the worker; installed by `toolchain/install-gno.sh`, not vendored.
- [@gnolang/gno-js-client](https://github.com/gnolang/gno-js-client) and [@gnolang/tm2-js-client](https://github.com/gnolang/tm2-js-client) (Apache-2.0)
- [Adena](https://adena.app) wallet: GnoLabs calls its browser API; the wallet itself is not bundled.
- [Next.js](https://nextjs.org), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com) (MIT)
- [Monaco Editor](https://github.com/microsoft/monaco-editor) and [@monaco-editor/react](https://github.com/suren-atoyan/monaco-react) (MIT)
- [Radix UI](https://www.radix-ui.com) primitives, [lucide-react](https://lucide.dev) icons (ISC), [sonner](https://sonner.emilkowal.ski), [clsx](https://github.com/lukeed/clsx), [tailwind-merge](https://github.com/dcastil/tailwind-merge), [zod](https://zod.dev), [react-markdown](https://github.com/remarkjs/react-markdown) and [remark-gfm](https://github.com/remarkjs/remark-gfm), [fflate](https://github.com/101arrowz/fflate) (MIT)
- [class-variance-authority](https://cva.style) and [idb-keyval](https://github.com/jakearchibald/idb-keyval) (Apache-2.0), [jsdiff](https://github.com/kpdecker/jsdiff) (BSD-3-Clause)
- [Geist](https://vercel.com/font) fonts (SIL Open Font License)
- AI answers come from [Groq](https://groq.com)'s API, called from the server.
- Demo video: voiceover by [Piper](https://github.com/rhasspy/piper) TTS with a public-domain voice, captions set in [Inter](https://rsms.me/inter/) (SIL Open Font License); music synthesized by `media/demo/bgm.py`.
