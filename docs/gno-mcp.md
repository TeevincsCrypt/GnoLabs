# Evaluation: gno-mcp

[gnoverse/gno-mcp](https://github.com/gnoverse/gno-mcp) (`gnomcp`) is an MCP
server and agent skill set for gno.land, written in Go on the official MCP Go
SDK and `gnoclient`. Evaluated at commit `9958650` (7 Dec 2026). Its README
describes it as work in progress, unaudited and pre-release.

## What it offers

- 25 tools: chain reads (render, eval, read packages with outlines and
  symbol extraction, accounts, status), indexer reads (realm lists, deploy
  and transaction history), writes (call, run, deploy) with an agent key or
  a user-authorized session, and key and faucet management.
- Built-in profiles for Onyx (`onyx-1`), mainnet (`gnoland-1`, read-only)
  and local gnodev, matching GnoStudio's networks.
- A `gno` skill: reference notes on interrealm semantics, security, patterns,
  Render, the stdlib and per-network facts, plus `gno-build`, `gno-audit`,
  `gno-debug` and `gno-onboard` workflows.
- Safety design: keys stay in gnokey, no signing on mainnet, chain output
  wrapped as untrusted content, an append-only write log.

## Fit with GnoStudio

| Question | Assessment |
|---|---|
| Can GnoStudio's server call it? | It is a stdio (and container) MCP server meant for agent clients such as Claude Code or Cursor. A Next.js route could spawn it, but that adds a Go binary next to the gno toolchain for reads GnoStudio already makes directly over RPC. |
| Does it replace GnoStudio's chain layer? | No. GnoLens and the Debugger need structured results (state lists, decoded messages, stack frames, source excerpts); gnomcp returns agent-oriented text budgets and envelopes. |
| Does it fit the AI assistant? | Partly. GnoStudio uses Groq chat completions without tool calling, so the model never acts on the chain. Wiring MCP tools to the model would let it query realms on its own, which conflicts with GnoStudio's rule that every chain fact on screen comes from a deterministic query, not from the model. |
| Write path | gnomcp signs with agent keys or sessions authorized through gnokey. GnoStudio signs only in the user's wallet, per transaction. Different trust models; GnoStudio's is the one the product requires. |

## Decision

Not integrated as a runtime dependency. GnoStudio already implements the
reads it needs with typed RPC calls, and its AI deliberately has no chain
tools.

What was used:

- **Facts, cross-checked.** Its network notes confirmed or corrected several
  details in GnoStudio: the tx-indexer GraphQL endpoint is `/graphql/query`
  (fixed), `node_info.version` identifies no release so GnoStudio now shows
  the node's `build_version` when present (fixed), simulation does not
  type-check on an inert chain (the deploy dialog's lint gate exists for
  this reason), and the `qpkgmeta_json` statuses and approver behaviour
  (reflected in GnoLens and the deploy messages).
- **Recommendation for users.** Developers who also work with an AI coding
  agent can install gnomcp alongside GnoStudio: the agent gets chain tools,
  GnoStudio gives the human a visual workspace over the same networks.

Re-evaluate when gnomcp ships a stable, audited release or an HTTP transport
that a web server can call without spawning processes.
