# GnoLabs Whitepaper

**A verifiable workspace for building, testing and shipping Gno realms**

Version 1.0 · December 2026

> GnoLabs is an independent developer tool. It is not an official Gno.land
> or NewTendermint product, and it has no token.

## Abstract

Gno.land runs smart contracts, called realms and packages, written in Gno, a
deterministic dialect of Go executed by the GnoVM. Writing a realm is
pleasant; shipping one is not. A developer moves between an editor, the `gno`
command line, a key manager, a block explorer, an indexer and a testnet
faucet, and must piece together what happened when something fails.

GnoLabs puts that whole loop in one browser workspace: write, compile, test,
review for security, fix with AI help, deploy from a wallet, call, inspect
and debug, on Gno.land mainnet, the Onyx testnet or a local node. Its rule is
simple: **everything on screen comes from a real source** (the gno
toolchain, the chain's RPC, its indexer, or a clearly labelled AI) and
**nothing is ever signed without the developer's explicit approval in their
own wallet**. This paper describes the problem, the design, the architecture
and the trust model behind it.

## 1. The problem

### 1.1 A fragmented loop

Shipping one realm today touches at least six tools:

| Step | Usual tool |
|---|---|
| Write | A local editor with partial Gno support |
| Compile and test | `gno lint`, `gno test` in a terminal |
| Sign and deploy | `gnokey maketx addpkg` with hand-written flags |
| Check it went live | `gnokey query vm/qpkgmeta_json`, gnoweb |
| Call it | `gnokey maketx call`, one flag per argument |
| Understand a failure | Raw transaction JSON, an indexer query |

Each switch loses context. Errors are read in one place and fixed in another;
a deployment hash is copied by hand into an explorer; a failed call shows a
stack trace that points at code the developer cannot see side by side.

### 1.2 Code that looks deployed but is not

Mainnet and Onyx run an `inert` code-submission policy: a new package is
stored but parked until an approver type-checks it and runs `init()`. A
parked package answers every ordinary query exactly as if it did not exist.
A transaction that "succeeded" can therefore leave nothing callable behind,
and the usual tools do not say why.

### 1.3 Mistakes that cost real tokens

Realms hold value. Common mistakes (a missing caller check, an exported
mutable variable, a panic that blocks a refund) are easy to make and
permanent once deployed: published packages cannot be changed.

### 1.4 AI that guesses

AI assistants can draft Gno code quickly, but they also invent APIs, rewrite
files silently and present guesses as facts. In a field where code is
immutable and holds funds, an assistant must propose, never decide.

### 1.5 Proof of use is hard to show

Teams that build on Gno.land are asked to show real deployments and real
transactions. Today that means collecting hashes by hand, with no single
page that anyone can check.

## 2. Design principles

1. **Nothing simulated.** Build results, test output, balances, block
   heights, transaction hashes and package statuses come from the toolchain
   or the chain. When a source is unavailable, the interface says so instead
   of filling the gap.
2. **Keys stay in the wallet.** GnoLabs never asks for a private key or a
   seed phrase. Every transaction is built in the page and signed in Adena,
   or shown as a gnokey command to run in the developer's own terminal.
3. **Explicit approval, every time.** Each deployment and call needs a ticked
   authorization and then the wallet's own approval. On mainnet a second
   confirmation states that real GNOT is spent and the result is permanent.
4. **AI proposes, the developer decides.** AI output is a reviewable diff.
   Nothing is written until the developer applies it, and a snapshot is taken
   first.
5. **Honest about limits.** The security analyzer is a review aid, not an
   audit, and says so. Known limitations are documented.
6. **Independent and configurable.** Product names and the logo are
   configuration, so the workspace can be rebranded without code changes.

## 3. The workspace

### 3.1 GnoForge: the editor

Projects live in the browser (IndexedDB) with a file tree, the Monaco editor,
snapshots and history. Developers start from six tested templates (Counter,
Guestbook, Simple Registry, Token Registry, Escrow, Community Board) or
**import their own package** as a zip, a folder or loose files. Import finds
the package by its `gnomod.toml` or its `.gno` files, lists every file it
leaves out, keeps the code byte for byte and proposes a path in the
developer's own address namespace.

### 3.2 The unified loop

One button runs the whole pipeline and records it:

```
validate → format → compile → test → security → inspect
        → AI fix (reviewed) → retest → deploy → verify
```

**Compile** is `gno lint`, which type-checks every file (`gno test` skips
type-checking packages without tests). **Test** is `gno test -v`, parsed per
test with gas. **Retest** compares results test by test with the previous
run. The loop produces a Markdown or JSON report that contains only results
that were actually produced.

### 3.3 AI assistant

The assistant explains code, writes tests and documentation, refactors,
explains compiler errors and failed transactions, and proposes fixes for real
test failures. Every file it proposes is validated on the server (paths,
file types) and shown as a diff. Security findings it reports are discarded
if they point at a file or line that does not exist, and the number
discarded is shown. The model has no chain tools: it cannot query or sign
anything.

### 3.4 Security review aid

Thirteen static rules drawn from the Gno security guidance flag patterns
such as caller identity used without an `IsCurrent()` guard, coins sent
without caller authorization, exported mutable package variables, user input
stored without a size limit, and `Render` iterating an entire collection. An optional AI review is labelled separately. Both
are aids for a human reviewer; neither is a formal audit.

### 3.5 Deploy and call

The deploy dialog proposes a path, checks that it is free and that the
package name matches, reads the gas price from the chain, runs `gno lint`
and `gno test` as a gate, and only then offers to sign. After the
transaction it follows the package with `vm/qpkgmeta_json` until it is
`live`, and explains an `inert` status if it lasts.

Any crossing function of a live realm can then be **called from the
browser**: arguments are checked against their Gno types (integer ranges,
booleans, addresses), coins can be attached, and the result shows the hash,
block, gas and the decoded return value, or the realm's panic message.

### 3.6 GnoLens and the Debugger

**GnoLens** inspects any package on any network: status, creator, storage,
rendered page, source, functions, exported and unexported state, expression
evaluation and transaction history. The **Debugger** takes a transaction
hash and shows its status, gas, fee, decoded messages, events, error type,
panic message, the Gno stack and the failing source line read from the
chain. An optional AI explanation sits apart from these facts.

### 3.7 Showcase

The Showcase lists every package deployed through GnoLabs on a network,
with its live status, creator, deploy transaction, and the number of
successful calls and distinct callers. Nothing on it is entered by hand: it
is computed from the chain on each visit (Section 6).

## 4. Architecture

```
Browser                                      GnoLabs server (Next.js)
───────────────────────────────              ────────────────────────────────
GnoForge (projects in IndexedDB) ──files──▶  /api/forge/exec ─▶ exec adapter
                                                                ├ local gno binary
                                                                └ remote worker
GnoLens · Debugger · Showcase ────────────▶  /api/lens, /api/debugger, /api/showcase
                                                 ├ chain RPC (abci_query, tx, block)
                                                 └ tx-indexer GraphQL
AI panel ─────────────────────────────────▶  /api/ai ─▶ AI provider (key server-side)
Deploy / Call ── Adena (user signs) ──────▶  chain RPC
```

**Execution adapter.** The server runs only three fixed commands, `gno fmt`,
`gno lint` and `gno test`, on files written to a fresh private temporary
directory, with no shell, a reduced environment, and limits on time, size,
output, concurrency and request rate. A serverless deployment forwards these
requests to a worker that runs the same code with the toolchain installed;
the worker can require a shared token.

**Chain access.** A small JSON-RPC client reads the node (`status`,
`abci_query`, `tx`, `block`), and history comes from the network's
tx-indexer. ABCI errors that arrive inside successful HTTP responses are
surfaced with their type.

**Wallet.** The page talks to Adena's injected API: connect, read the
account and network, switch or add the network, and `DoContract` with a
`/vm.m_addpkg` or `/vm.m_call` message. The page never sees a key.

**Persistence.** Projects, snapshots, builds, reports and deployment records
stay in the developer's browser. There is no server database and no account.

## 5. Trust and security model

| Concern | Measure |
|---|---|
| Private keys | Never requested, never handled. Signing happens in Adena or gnokey. |
| Unwanted transactions | Two-step approval (checkbox, then wallet); a second confirmation on mainnet. |
| Server command execution | Three fixed argument vectors, no shell, private temp directory, limits, optional token, rate limits. |
| User code on the server | Written only for a run and deleted afterwards; never stored. |
| API keys | The AI key and worker token stay on the server. |
| AI output | Validated paths and file types, shown as a diff, applied only by the developer after a snapshot. |
| Misleading results | Every value has a source; unavailable sources are reported as unavailable. |
| Wrong network | Chain IDs are checked against the node; a wallet on another network is detected and must switch first. |

GnoLabs does not perform formal audits, does not custody funds, and does not
sign on anyone's behalf.

## 6. Verifiability

Every deployment that GnoLabs prepares, in Adena or as a gnokey command,
carries the memo `Deployed with GnoLabs`; calls carry `Called with GnoLabs`.
The memo is fixed so that it survives rebranding. The Showcase asks the
network's tx-indexer for successful transactions with the deploy memo, reads
each package's status from the chain and counts its successful calls and
distinct callers. Each row links to the transaction, the package in GnoLens
and the network's own explorer, so anyone can check every number without
trusting GnoLabs.

## 7. Networks

| Network | Chain ID | Use |
|---|---|---|
| Gno.land mainnet | `gnoland-1` | Production. Real GNOT, no faucet, permanent packages. |
| Onyx testnet | `onyx-1` | Rehearsal. Runs mainnet's release line with faucet funds. |
| Local gnodev | `dev` | Fast iteration on the developer's machine. |

Mainnet and Onyx run the same code and the same `inert` policy, so the
recommended path is: iterate locally, rehearse on Onyx, ship to mainnet.
Endpoints come from the Gno.land network documentation and are fixed in the
code, never guessed.

## 8. Limitations

- One package per project; multi-package workspaces are not yet supported.
- Calls accept basic argument types only; composite parameters cannot be
  passed in a call message. `MsgRun` is not offered (it is allowlisted on
  mainnet and Onyx).
- Adena is the only browser wallet supported.
- The Showcase finds deployments by memo, shows the newest 40 packages and
  counts at most 100 transactions per package.
- The security analyzer catches common patterns; it can miss real issues and
  flag safe code.
- Results of `gno lint` reflect the server's toolchain release; during a
  chain upgrade it can differ from what the chain's approver decides.

## 9. Roadmap

These are intentions, not commitments, and none is available today:

- Multi-package projects with local imports between them.
- More wallets as they implement a compatible injected API.
- Shareable read-only project links for code review.
- A richer call form for composite argument types as the chain allows them.
- Gas and storage estimates before signing, from simulation where it is
  meaningful on the `inert` policy.

## 10. Conclusion

GnoLabs shortens the distance between an idea and a live realm without
asking developers to trust it blindly. It runs the real toolchain, reads the
real chain, keeps keys in the wallet, keeps AI in a reviewable lane, and
leaves a public trail that anyone can verify.

---

*This document describes GnoLabs as built. Product names are configurable;
Gno.land, GnoVM, gnoweb, gnokey and Adena belong to their respective owners.*
