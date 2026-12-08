# Installation

GnoStudio needs Node.js 20.9 or newer. Building and testing Gno code also
needs the gno toolchain; without it every other feature still works and the
IDE reports the toolchain as unavailable.

## 1. Run the app

```bash
git clone <this repository> gnostudio
cd gnostudio
npm install
cp .env.example .env.local        # then edit it
npm run dev                       # http://localhost:3000
```

Open the app at `http://localhost:3000`, not `127.0.0.1`: the Next.js dev
server only serves its client assets to the host name it was started for.

`npm run dev` and `npm run build` first generate the template module and
copy Monaco into `public/monaco` (the editor is self-hosted; no CDN).

## 2. Install the gno toolchain

```bash
toolchain/install-gno.sh /opt/gno-onyx
```

The script needs git and Go (with `GOTOOLCHAIN=auto` it fetches the Go version
gno requires). It:

1. clones `gnolang/gno` at the tag Onyx runs (`GNO_VERSION`, default
   `v1.8.1-rc.1`) and builds `gno`, `gnokey` and `gnodev` with the version
   stamped in, so `gno version` reports it;
2. clones the `chain/onyx` tag for the genesis package sources;
3. seeds the gno module cache with the 84 packages listed in
   `toolchain/onyx-genesis-packages.txt`, so `gno lint` and `gno test`
   resolve imports such as `gno.land/p/nt/avl/v0` offline.

Then add to `.env.local`:

```bash
GNOSTUDIO_EXEC_MODE=local
GNO_BIN=/opt/gno-onyx/bin/gno
GNOROOT=/opt/gno-onyx/gnoroot
```

Before relying on the default version, compare it with what the chain runs:
GnoLens shows the node's release when the node reports it, and the chain's
upgrade ledger is `misc/deployments/onyx.gno.land/` in `gnolang/gno`. Build
against the same release; code that lints on another release can be parked
and never enabled on Onyx. Override with `GNO_VERSION=<tag> toolchain/install-gno.sh`.

## 3. Optional: Groq

Create a key at console.groq.com and set `GROQ_API_KEY` in `.env.local`. The
key is only read on the server.

## 4. Optional: a local chain

```bash
cd templates/counter
GNOROOT=/opt/gno-onyx/gnoroot /opt/gno-onyx/bin/gnodev local .
```

gnodev serves RPC at `http://127.0.0.1:26657` (chain ID `dev`) and gnoweb at
`http://127.0.0.1:8888`. The *Local gnodev* network appears in GnoStudio when
`GNOSTUDIO_ENABLE_LOCAL_NETWORK=1` or in development mode.

## Docker (app + toolchain)

The `Dockerfile` builds the toolchain and the app into one image that runs in
local execution mode:

```bash
docker build -t gnostudio .
docker run -p 3000:3000 -e GNOSTUDIO_EXEC_TOKEN=change-me gnostudio
```

The same image serves as the execution worker for a Vercel deployment (see
below). Set `GNOSTUDIO_EXEC_TOKEN` whenever the container is reachable by
others.

## Vercel

The hosted instance at https://gnostudio.vercel.app is a Vercel project
linked to this repository: every push to `main` deploys to production.

Vercel functions cannot run the gno binary, so a Vercel deployment uses a
worker for builds and tests:

1. Deploy the Docker image somewhere with a public HTTPS URL, with
   `GNOSTUDIO_EXEC_TOKEN=<secret>`.
2. In the Vercel project set `GNOSTUDIO_EXEC_MODE=remote`,
   `GNOSTUDIO_WORKER_URL=https://<worker>` and
   `GNOSTUDIO_WORKER_TOKEN=<the same secret>`, plus `GROQ_API_KEY`.
3. Deploy. The Settings page shows whether the worker answered and which gno
   version it runs.

Without a worker, the Vercel deployment still offers GnoLens, the Debugger,
the security analyzer, AI, deployment and the editor; builds and tests report
that no toolchain is available.

To let the public use the worker through your Vercel app without handing out
the token, leave `GNOSTUDIO_EXEC_TOKEN` unset on Vercel (the browser then
needs no token) and keep it set on the worker: only your Vercel server knows
the worker token. Tune `GNOSTUDIO_EXEC_RATE_PER_MIN` to taste.
