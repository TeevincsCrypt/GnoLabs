# Known limitations

GnoLabs reports only what it measured. These are the places where it
measures less than you might expect.

## Editor

- Monaco provides Go syntax highlighting for `.gno` files. There is no Gno
  language server: no completion, hover or go-to-definition. Errors come from
  running `gno lint` and appear as markers after you compile.
- Projects live in the browser's IndexedDB. Clearing site data deletes them;
  download a zip from the IDE menu to keep a copy. There is no sync between
  browsers or machines.

## Builds and tests

- Builds need the gno toolchain on the server or a worker. A Vercel
  deployment without a worker cannot build or test (it says so).
- The toolchain checks code against its own release. If it differs from the
  release Onyx runs, results can differ from what the chain's approver
  decides.
- Imports are resolved from the module cache, seeded with Onyx's genesis
  packages. Packages deployed after genesis are fetched from the chain by gno,
  which needs outbound network access from the server. gno's fetcher picks
  the RPC from the import path's domain, so `gno.land/…` imports resolve
  against mainnet.
- One package per project. Filetests (`*_filetest.gno`) run as part of
  `gno test` but are not broken out per case in the Tests panel.
- Each run is limited to 60 s, 512 KiB of output, 64 files and 1 MiB of
  source (configurable).

## Security analyzer

- 13 pattern rules over a lightweight scanner, not a type-checker or a
  formal verifier. It can miss vulnerabilities and can flag safe code.
- AI findings are model output. GnoLabs discards findings that point at a
  file or line that does not exist, but cannot check whether the reasoning is
  right. Neither is an audit.

## AI

- Requires `GROQ_API_KEY`. Model output can be wrong; every file change is
  shown as a diff and applied only when you accept it, and the
  Debugger separates the AI's explanation from chain facts.
- Large projects are truncated to about 180,000 characters of context, active
  file first.

## GnoLens

- State discovery evaluates at most 60 package-level values. Values are shown
  as `vm/qeval` prints them; large structures are not expanded into a tree.
- Parked (inert) packages cannot be read at all; GnoLens can only report
  their status.
- Transaction history requires the network's tx-indexer. Local gnodev has
  none unless one is configured (`NEXT_PUBLIC_LOCAL_INDEXER_URL`).

## Debugger

- The source excerpt is read from the chain at the current state. Packages
  are immutable, so it matches the code that ran.
- The Debugger reads one transaction. It does not replay it or step through
  it.

## Wallet and deployment

- Adena is the only browser wallet supported. Adena has no programmatic
  disconnect; *Disconnect* makes GnoLabs forget the connection, and you
  revoke the site in Adena's settings.
- The browser signs `addpkg` (deploy) and `call`. Calls take arguments of
  basic types only (numbers, `bool`, `string`, `address` and named types
  based on them); composite parameters cannot be passed in a call message.
  `MsgRun` is not offered.
- Import reads at most 200 files and 1.5 MB, and only package files.
- The Showcase finds deployments by memo, so packages deployed without
  GnoLabs, or with the memo removed, are not listed. It shows the newest 40
  packages and counts at most 100 transactions per package.
- Mainnet transactions spend real GNOT. GnoLabs asks for an extra
  confirmation there but cannot undo anything: deployed packages are
  permanent.
- After a deployment, GnoLabs polls for the package to go live for 90 s;
  re-check later from Deployments if it is still parked.

## Hosting

- Rate limits are in memory per server instance. Behind several instances
  or serverless cold starts they are approximate; put a real limiter in front
  of a public deployment.
