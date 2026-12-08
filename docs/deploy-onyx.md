# Deploying to Onyx

Onyx (`onyx-1`) is the current Gno.land testnet. It runs mainnet's release
line, takes each upgrade first, and uses the same rules for code. GnoStudio
deploys only to Onyx and a local gnodev; mainnet is read-only.

| Setting | Value |
|---|---|
| Chain ID | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| gnoweb | `https://onyx.testnets.gno.land` |
| tx-indexer | `https://indexer.onyx.testnets.gno.land/graphql/query` |
| Faucet | `https://faucet.gno.land` |

## Before you deploy

1. **Lint against Onyx's release.** Onyx runs the `inert` code-submission
   policy: it stores a submitted package without type-checking it, so a
   simulation or a broadcast succeeds even for code that does not compile.
   The package is then parked and never enabled. GnoStudio's deploy dialog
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
5. **Fund the account** from the faucet. The fee is gas wanted × the chain's
   gas price (`auth/gasprice`, `1ugnot` per 1000 gas when this was written);
   GnoStudio reads the price from the chain and adds 10%. The account also
   pays the storage deposit when the package is enabled, so keep a margin.

## With Adena

1. Install Adena, create or import an account, and fund it on Onyx.
2. In GnoStudio, connect the wallet from the top bar. If the wallet is on
   another network, the top bar says so and offers to switch; Adena asks
   you to approve the switch (and to add the network if it does not know it).
3. Open the project in GnoForge and click **Deploy**.
4. Review the path, gas and fee, wait for the lint and test gate, tick the
   authorization box, and click **Sign in Adena**. Adena shows the
   transaction; nothing is sent until you approve it there.
5. GnoStudio shows the transaction hash, height and gas used from the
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

GnoLens' Functions tab lists every exported function with its signature and
a `gnokey maketx call` command:

```bash
gnokey maketx call -pkgpath gno.land/r/<address>/counter -func Increment \
  -gas-fee 1000000ugnot -gas-wanted 5000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <your-key-name>
```

`MsgRun` (gnokey `maketx run`) is restricted to an allowlist on Onyx; deploy
logic as a realm and call it instead.
