# Architecture

GnoStudio is one Next.js application. The browser holds the user's projects;
the server runs the gno toolchain, talks to Gno.land nodes and calls the AI
provider. Nothing on the server stores user code.

```
Browser (React, Monaco, Adena)                Next.js server (route handlers)
─────────────────────────────────             ─────────────────────────────────────
GnoForge IDE  ── files ─────────────────────▶ /api/forge/exec ──▶ exec adapter
  projects, snapshots, builds,                                     ├─ local: gno fmt|lint|test
  reports, deployments (IndexedDB)                                 │   in a private temp dir
                                                                   └─ remote: another GnoStudio
                                                                       instance (worker)
GnoLens / Debugger / Deployments ──────────▶ /api/lens, /api/lens/address,
                                              /api/debugger/tx ──▶ tm2 JSON-RPC (abci_query,
                                                                   tx, block, status)
                                                                 ─▶ tx-indexer GraphQL
AI panel, Debugger, Security ──────────────▶ /api/ai ──▶ Groq chat completions
                                                         (key server-side only)
Deploy dialog ── Adena DoContract (user signs in the wallet) ──▶ chain RPC
```

## Source layout

| Path | What lives there |
|---|---|
| `src/app/` | `page.tsx` is the public landing page at `/`. The `(workspace)` route group holds the app pages, which share the sidebar shell: Overview (`/overview`), GnoForge, GnoLens, Debugger, Security, Deployments, Docs, Settings. `api/` holds the route handlers. |
| `src/components/` | UI. `forge/` is the IDE, `lens/`, `debugger/`, `security/`, `deployments/`, `overview/`, `settings/` are the other screens, `ui/` the design system, `shell/` the sidebar and top bar, `providers/` workspace and wallet state. |
| `src/lib/exec/` | Execution adapter: path and size limits, the local runner, output parsers. |
| `src/lib/gno/` | Network definitions, JSON-RPC client, tx decoding and execution parsing, indexer queries, GnoLens queries, package path rules, the validator. |
| `src/lib/analyzer/` | Static security rules (13) over a lightweight Gno scanner. |
| `src/lib/ai/` | Groq client, prompts, response validation. |
| `src/lib/forge/` | Project model, the unified loop, report rendering, deployment helpers and verification. |
| `src/lib/store/` | IndexedDB persistence (idb-keyval) and browser settings. |
| `src/lib/wallet/` | Adena injected-API wrapper. |
| `templates/` | The six starter packages, each passing `gno lint` and `gno test`. Compiled into `src/lib/templates/generated.ts` at build time. |
| `toolchain/` | Installer for the gno toolchain pinned to Onyx's release, and the module-cache seeder. |
| `tests/` | Vitest unit tests for parsers, the analyzer and tx decoding. |

## Execution adapter

`src/lib/exec/adapter.ts` picks a mode from `GNOSTUDIO_EXEC_MODE`:

- **local**: runs the `gno` binary from `GNO_BIN`.
- **remote**: forwards the request to `GNOSTUDIO_WORKER_URL`, another
  GnoStudio deployment running in local mode (for example the Docker image).
  The serverless deployment on Vercel uses this mode because a function
  cannot ship the toolchain.
- **disabled**: reports `toolchain_unavailable`. No results are ever
  simulated.
- **auto** (default): local if the binary runs, else remote if a worker URL
  is set, else disabled.

The local runner (`src/lib/exec/local.ts`):

1. validates every path (relative, no `..`, conservative character set) and
   enforces limits: 64 files, 256 KiB a file, 1 MiB in total;
2. writes only package files (`.gno`, `gnomod.toml`, `.md`, `LICENSE`) into
   a fresh `mkdtemp` directory with mode 0600;
3. runs one of three fixed argument vectors with `execFile` and no shell:
   `gno fmt -w .`, `gno lint .` or `gno test -v .`. User input never reaches
   argv;
4. gives the process a reduced environment (PATH, HOME, GNOROOT, GNOHOME and
   proxy settings), a timeout (`GNOSTUDIO_EXEC_TIMEOUT_MS`, 60 s by default),
   an output cap (512 KiB) and a concurrency semaphore
   (`GNOSTUDIO_EXEC_CONCURRENCY`, 2 by default);
5. parses diagnostics (`file:line:col: message (code=…)`), per-test results
   (gno writes them to stderr), gas per test and missing dependencies, then
   deletes the directory.

The endpoint is rate limited per IP (`GNOSTUDIO_EXEC_RATE_PER_MIN`) and can
require a shared token (`GNOSTUDIO_EXEC_TOKEN`, sent as the
`x-gnostudio-exec-token` header and compared in constant time). Gno code run
by `gno test` executes inside the GnoVM, which has no file system, network or
process access, but a public deployment should still set a token, run the
worker in a container, and keep the limits.

Result statuses: `success`, `failure` (the tool ran and reported problems),
`dependency_missing`, `toolchain_unavailable`, `timeout` and `error`. The UI
shows each one differently; a compile failure is never shown as a test
failure.

### Why `gno lint` is the compile step

`gno test` skips type-checking a package that has no test files, so GnoStudio
uses `gno lint`, which type-checks every file, as its compile step and runs
`gno test` only when the package compiles.

### Dependencies

The toolchain resolves imports from its module cache. `toolchain/install-gno.sh`
seeds that cache with the packages in Onyx's genesis, so builds work offline.
Imports of packages deployed later are fetched from the chain by gno itself
when the server has network access.

## Chain access

`src/lib/gno/rpc.ts` is a small tm2 JSON-RPC client. Every value comes from a
node: `status`, `abci_query` (`vm/qrender`, `vm/qfile`, `vm/qfuncs`,
`vm/qeval`, `vm/qpkg_json`, `vm/qdoc`, `vm/qpkgmeta_json`, `vm/qstorage`,
`vm/qpaths`, `auth/accounts/…`, `auth/gasprice`), `tx` and `block`. ABCI
errors arrive inside an HTTP 200 response and are surfaced with their error
type.

Transaction history comes from the network's tx-indexer GraphQL endpoint
(`/graphql/query`). A local gnodev has no indexer, so history is unavailable
there and the UI says so.

### GnoLens state

`vm/qdoc` omits unexported variables declared in grouped `var (…)` blocks, so
state discovery uses `vm/qpkg_json` for the names, `vm/qdoc` for doc
comments and positions, and `vm/qeval` for each value (60 at most, AVL trees
also report their `Size()`). Exported and unexported state are listed
separately.

### Parked (inert) packages

Onyx runs the `inert` code-submission policy: a new package is parked until
an approver type-checks it and runs `init()`. A parked package answers every
ordinary query exactly like a path that does not exist, so GnoLens and the
deployment verifier ask `vm/qpkgmeta_json` first, which returns
`live`, `inert` or `absent`.

## Transaction Debugger

`/api/debugger/tx` normalises a base64 or hex hash, fetches the transaction,
decodes its messages (`src/lib/gno/tx.ts`), and parses the execution result:
error type, panic message, Gno stack frames, events, gas. When a frame points
into a `gno.land/…` file, the route reads that file from the chain and returns
the lines around the failing one. Everything on the Debugger page up to the
AI section is a chain fact. The AI explanation is requested separately and is
shown as probable causes and suggested fixes, never as facts.

## AI

`src/lib/ai/run.ts` builds one request per task (explain, improve, generate,
tests, docs, refactor, explain an error, fix, security review, explain a
transaction, chat). File-producing tasks must return JSON; the server rejects
any proposed file whose path is invalid or is not a package file. AI security
findings that point at a file or line that does not exist are discarded and
counted. The client shows every proposal as a diff and writes nothing until
the user applies it, after saving a snapshot.

## Unified loop

`src/lib/forge/pipeline.ts` runs validate → format check → compile → test →
security → inspect and records a `DevReport`. Fix asks the AI for a patch for
the real failures, which the user reviews; Retest reruns compile and test and
compares the results test by test. Deploy and Verify use the wallet and the
chain. The report (Markdown or JSON) contains only results that were produced.

## Wallet and deployment

`src/lib/wallet/adena.ts` wraps the injected Adena API: `AddEstablish`,
`GetAccount`, `GetNetwork`, `SwitchNetwork`, `AddNetwork` and `DoContract`
with a `/vm.m_addpkg` message. The page never sees a key. Mainnet is
read-only in GnoStudio. The gnokey tab produces the equivalent
`gnokey maketx addpkg` command for people who sign on the command line.

## Persistence

Projects, snapshots (40 per project), builds, reports and deployment records
live in IndexedDB in the user's browser and are synchronised across tabs with
a BroadcastChannel. Settings live in localStorage. There is no server
database and no account system.
