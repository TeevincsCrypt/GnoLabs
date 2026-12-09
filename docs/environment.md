# Environment variables

Copy `.env.example` to `.env.local`. Variables without `NEXT_PUBLIC_` are read
only on the server and never reach the browser.

## AI

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` | unset | Enables the AI assistant. Without it AI buttons explain that AI is not configured. |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Chat model. Settings lists the models your key can use. |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | OpenAI-compatible base URL. |
| `GNOSTUDIO_AI_RATE_PER_MIN` | `20` | AI requests per IP per minute. |

## Execution

| Variable | Default | Purpose |
|---|---|---|
| `GNOSTUDIO_EXEC_MODE` | `auto` | `local`, `remote`, `disabled` or `auto`. See [architecture](architecture.md#execution-adapter). |
| `GNO_BIN` | `gno` | Path to the gno binary (local mode). |
| `GNOROOT` | unset | gno source root (stdlibs). Set it to the path the installer printed. |
| `GNOHOME` | gno's default | gno home holding the module cache. Only needed if you seeded a non-default location. |
| `GNOSTUDIO_EXEC_TOKEN` | unset | When set, `/api/forge/exec` requires this token in `x-gnostudio-exec-token`. Users enter it in Settings. |
| `GNOSTUDIO_WORKER_URL` | unset | Base URL of a GnoStudio worker (remote mode). |
| `GNOSTUDIO_WORKER_TOKEN` | unset | Token this server sends to the worker. |
| `GNOSTUDIO_EXEC_TIMEOUT_MS` | `60000` | Kill a gno run after this long. |
| `GNOSTUDIO_EXEC_CONCURRENCY` | `2` | Concurrent gno processes per server instance. |
| `GNOSTUDIO_EXEC_RATE_PER_MIN` | `30` | Executions per IP per minute. |

## Networks

| Variable | Default | Purpose |
|---|---|---|
| `GNOSTUDIO_ENABLE_LOCAL_NETWORK` | on in development | Offer the *Local gnodev* network in production builds. Only useful when the server runs next to gnodev. |
| `NEXT_PUBLIC_LOCAL_RPC_URL` | `http://127.0.0.1:26657` | RPC URL of the local node. |
| `GNOSTUDIO_RPC_TIMEOUT_MS` | `12000` | Timeout for each RPC request. |
| `GNOSTUDIO_LENS_RATE_PER_MIN` | `240` | GnoLens and Debugger requests per IP per minute. |

Onyx and mainnet endpoints are fixed in `src/lib/gno/networks.ts` and come
from the official network documentation.

## Branding

| Variable | Default |
|---|---|
| `NEXT_PUBLIC_PRODUCT_NAME` | `GnoStudio` |
| `NEXT_PUBLIC_FORGE_NAME` | `GnoForge` |
| `NEXT_PUBLIC_LENS_NAME` | `GnoLens` |
| `NEXT_PUBLIC_LOGO_URL` | `/brand/logo.png` (a path under `public/` or an absolute URL) |

`NEXT_PUBLIC_` values are inlined at build time; rebuild after changing them.
The browser tab icons are files, not variables: replace `src/app/icon.png`,
`src/app/apple-icon.png` and `src/app/favicon.ico` to change them.
