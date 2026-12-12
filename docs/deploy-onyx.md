# Deploying to mainnet and Onyx

GnoLabs deploys to Gno.land mainnet, to the Onyx testnet and to a local
gnodev. Onyx runs mainnet's release line, takes each upgrade first, and uses
the same rules for code, so a package that goes live on Onyx goes live on
mainnet. Test on Onyx (free faucet GNOT), then deploy the same project to
mainnet.

| Setting | Mainnet | Onyx |
|---|---|---|
| Chain ID | `gnoland-1` | `onyx-1` |
| RPC | `https://rpc.gno.land:443` | `https://rpc.onyx.testnets.gno.land:443` |
| gnoweb | `https://gno.land` | `https://onyx.testnets.gno.land` |
| tx-indexer | `https://indexer.gno.land/graphql/query` | `https://indexer.onyx.testnets.gno.land/graphql/query` |
| Faucet | none | `https://faucet.gno.land` |
| Code submission | `inert`: parked, then enabled by the approvals oracle | same |

Pick the network in the top bar (or in Settings). Every dialog shows which
network it will sign for.

## Mainnet

Mainnet (`gnoland-1`) launched on 2026-09-12. What changes compared with
Onyx:

- **Real GNOT.** Fees, storage deposits and coins sent to a realm are real
  tokens. There is no faucet: the account must already hold GNOT.
- **Permanent and public.** A deployed package can never be changed or
  removed, and its source is public. Pick the path carefully; a typo stays
  forever.
- **An extra confirmation.** The deploy and call dialogs ask you to confirm
  that you are on mainnet, that real GNOT is spent and that you tested the
  code first, in addition to the usual authorization. Adena then shows the
  transaction for your final approval.
- **The same rules otherwise.** Anyone may submit a package; it is parked
  (`inert`) until the approvals oracle type-checks it and runs `init()`,
  usually within seconds. Your own address namespace,
  `gno.land/r/<your g1 address>/…`, needs no registration. `MsgRun` is
  restricted to an allowlist, as on Onyx.

GnoLabs lints and tests against the release its toolchain runs (Settings
shows it; GnoLens shows the node's `build_version`). Mainnet and Onyx are on
the same release line; when they differ during an upgrade, lint against the
one mainnet reports before deploying there.

## Bring your own project

Templates are a starting point; any Gno package you already have can be
deployed the same way. In GnoForge, click **New project → Import your
project** and give it:

- a **.zip** of the package (or of a repository that contains it),
- a **folder** (the browser asks for permission to read it), or
- the **files** themselves (`gnomod.toml`, `.gno` sources and tests,
  `README.md`, `LICENSE`). Drag and drop works too.

GnoLabs looks for packages by their `gnomod.toml` (or `gno.mod`), or else
by directories that hold `.gno` files. If it finds several, pick one. It
lists every file it leaves out (other file types, hidden and `node_modules`
directories, files that are not UTF-8) and imports at most 200 files and
1.5 MB. Nothing is uploaded: the project is stored in your browser.

Your code is imported as it is. Only the `module` line of `gnomod.toml`
follows the package path you choose (a `gnomod.toml` is added if the package
has none). GnoLabs proposes `gno.land/r/<your g1 address>/<package name>`
(or `/p/` for a pure package) once Adena is connected; the last path element
must equal the `package` clause, and GnoLabs tells you if it does not
instead of rewriting your code.

Then run the loop as for any project: compile, test, security, deploy.

## Before you deploy

1. **Lint against Onyx's release.** Onyx runs the `inert` code-submission
   policy: it stores a submitted package without type-checking it, so a
   simulation or a broadcast succeeds even for code that does not compile.
   The package is then parked and never enabled. GnoLabs's deploy dialog
   runs `gno lint` and `gno test` first and blocks the deployment if either
   fails. Make sure the server's toolchain is the release Onyx runs (Settings
   shows the gno version; GnoLens shows the node's release when the node
   reports it).
2. **Pick a path you may use.** Your own address namespace is always
   allowed: `gno.land/r/<your g1 address>/<name>`. The deploy dialog proposes
   it. Other namespaces must be registered to you.
3. **Match the package name.** The last path element (before any `/vN`) must
   equal the `package` clause.
4. **Pick a new path.** Deployed packages are immutable; a path that already
   holds a live package refuses a second deployment (`/vm.PkgExistError`).
   The dialog checks the path first. A path that holds *your* parked package
   accepts a resubmission from the same key.
5. **Fund the account**: from the faucet on Onyx; on mainnet the account
   must already hold GNOT. The fee is gas wanted × the chain's
   gas price (`auth/gasprice`, `1ugnot` per 1000 gas when this was written);
   GnoLabs reads the price from the chain and adds 10%. The account also
   pays the storage deposit when the package is enabled, so keep a margin.

## With Adena

1. Install Adena, create or import an account, and fund it (Onyx: faucet;
   mainnet: GNOT you hold).
2. In GnoLabs, connect the wallet from the top bar. If the wallet is on
   another network, the top bar says so and offers to switch; Adena asks
   you to approve the switch (and to add the network if it does not know it).
3. Open the project in GnoForge and click **Deploy**.
4. Review the path, gas and fee, wait for the lint and test gate, tick the
   authorization box (and, on mainnet, the real-funds confirmation), and
   click **Sign in Adena**. Adena shows the
   transaction; nothing is sent until you approve it there.
5. GnoLabs shows the transaction hash, height and gas used from the
   chain's response, then polls `vm/qpkgmeta_json` until the package is
   `live` (up to 90 s).

## With gnokey

The **gnokey** tab produces the command for the same deployment. Run it from
the package directory (download the project as a zip from the IDE menu):

```bash
gnokey maketx addpkg \
  -pkgdir . \
  -pkgpath gno.land/r/<address>/counter \
  -gas-fee 55000ugnot \
  -gas-wanted 50000000 \
  -memo "Deployed with GnoLabs" \
  -broadcast \
  -chainid onyx-1 \
  -remote https://rpc.onyx.testnets.gno.land:443 \
  <your-key-name>
```

Sign with a gnokey built from the release the chain runs: Onyx refuses
transactions encoded by gno clients older than v1.7.1 with `tx decode error`.
After broadcasting, paste the hash into **Deployments → Import** to track the
package.

## After the transaction

`vm/qpkgmeta_json` reports one of:

| Status | Meaning | What to do |
|---|---|---|
| `live` | The approver type-checked the package and ran `init()`. | Inspect it in GnoLens, call it. |
| `inert` | Submitted, parked. | Normally lasts seconds. If it persists after a minute: an imported package may itself be parked (the approver re-checks for about 10 minutes), or the package failed the approver's checks. Lint against the chain's release, make sure the account can pay the storage deposit, then redeploy to the same path with the same key. |
| `absent` | Nothing at that path. | Check the transaction in the Debugger. |

A parked package cannot be read, rendered or called; every ordinary query
answers as if it did not exist. GnoLens and Deployments ask
`qpkgmeta_json` so they can tell the two apart.

**Verify** (in the IDE's Loop tab, or Re-check in Deployments) compares the
deployed file list with your project and renders the realm.

## Calling the realm

Once the package is `live`, the deploy result offers **Call a function**,
which opens GnoLens' Functions tab. Every top-level crossing function
(`func F(cur realm, …)`) has a **Call** button:

1. Fill in the arguments. GnoLabs checks them against their Gno types:
   integers are range-checked for their size, `bool` must be `true` or
   `false`, an `address` that is not a `g1…` address gets a warning.
   Slices, maps, pointers and other composite parameters cannot be passed in
   a call message and are refused.
2. Optionally attach coins (`1000000ugnot`), paid to the realm.
3. Review the gas and the fee (from the chain's gas price, +10%), tick the
   authorization box and click **Review & sign in Adena**. Adena shows the
   `/vm.m_call` transaction; nothing is sent until you approve it there.
4. GnoLabs shows the hash, block, gas used and the decoded return value, or
   the realm's panic message if the call failed. Open it in the Debugger for
   the full trace; the Transactions tab now lists it.

The gnokey tab shows the same call for the command line:

```bash
gnokey maketx call \
  -pkgpath gno.land/r/<address>/counter \
  -func Increment \
  -gas-fee 11000ugnot -gas-wanted 10000000 \
  -memo "Called with GnoLabs" \
  -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  <your-key-name>
```

A call that the realm refuses with a panic is usually rejected by the node
before it reaches a block; GnoLabs then reports the node's message and says
that nothing was recorded on chain.

## Showcase

**Showcase** lists every package deployed through GnoLabs on the selected
network. Deployments that GnoLabs prepares, in Adena or as a gnokey command,
carry the memo `Deployed with GnoLabs`; the page asks the network's
tx-indexer for successful transactions with that memo, then reads each
package's status from the chain and counts its successful calls and distinct
callers from the indexer. Every row links to the deploy transaction, the
package in GnoLens and gnoweb, so anyone can check it. Nothing on the page is
entered by hand, so it shows only what actually happened on chain.

`MsgRun` (gnokey `maketx run`) is restricted to an allowlist on Onyx; deploy
logic as a realm and call it instead.
