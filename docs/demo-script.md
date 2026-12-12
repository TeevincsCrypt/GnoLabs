# Demo script (about 5 minutes)

The flow: escrow realm → failing test → AI fix → retest → security →
deploy to Onyx → inspect in GnoLens → report. Every result shown comes from
the toolchain, the AI provider or the chain; nothing is staged.

**Before recording**

- For a submission that must be on mainnet, select *Mainnet* for steps 7 and
  8; everything else is the same (see [Proof of use](proof.md)). Rehearse on
  Onyx first.
- Server with the toolchain (`Settings → Toolchain execution` shows
  *available* and the gno version) and `GROQ_API_KEY` set.
- Adena installed, on Onyx, funded from the faucet (≥ 1 GNOT is plenty).
- An empty browser profile, so the Overview starts clean.

## 1. Landing and Overview (20 s)

Open `/` for the landing page, then **Open workspace** to reach
**Overview** (`/overview`). Point out the toolchain card (real `gno version`), the AI
card, the wallet card and the live Onyx card (block height and gas price
read from the RPC).

## 2. Create the escrow realm (30 s)

**New project → Escrow Realm**, name it `escrow-demo`. GnoForge opens with
`escrow.gno`, `escrow_test.gno`, `gnomod.toml` and `README.md`. Mention that
every template ships with tests that pass on the toolchain Onyx runs.

Click **Test**: six tests pass, each with its gas.

## 3. Break it (30 s)

In `escrow.gno`, delete the caller check in `Release`:

```go
	if cur.Previous().Address() != e.Buyer {
		panic("only the buyer can release")
	}
```

Save (Ctrl+S) and click **Run loop**. The loop runs validate, format,
compile, test, security and inspect. Compile succeeds; the Tests panel shows
`TestOnlyBuyerReleases` failing with `func should abort`, the five others
passing. Note that GnoLabs distinguishes the two: the code compiles, a
test fails.

## 4. AI fix with review (45 s)

In the **Loop** tab click **Fix with AI**. The AI receives the real failure
output and the files and proposes a patch. The review dialog shows the diff;
nothing has changed yet. Accept it. GnoLabs snapshots the project first
(menu → History shows the snapshot).

If the model proposes something else, reject it and restore the three lines
by hand; the point is that the user decides.

## 5. Retest (20 s)

Click **Retest**. The comparison lists `TestOnlyBuyerReleases` under
*fixed*, no new failures, five still passing, and compile status before and
after.

## 6. Security (30 s)

Open the **Security** tab (or the Security page with this project). Static
findings come from 13 deterministic rules; each shows the rule, the line and
the remediation. Click **AI review** for model findings, labelled
*AI · unverified*. Say it out loud: this is a review aid, not an audit.

## 7. Deploy to Onyx (60 s)

Click **Deploy**. The dialog:

- proposes `gno.land/r/<your address>/escrow` and checks that the path is
  free;
- reads the gas price from the chain and computes the fee;
- reruns lint and tests as a gate (Onyx does not type-check at submission,
  so this is the only check before the package is parked);
- requires ticking the authorization box.

Click **Sign in Adena**, approve in the wallet. The dialog shows the real
transaction hash, height and gas used, then polls the package status from
`inert` to `live`.

Show the **gnokey** tab briefly: the same deployment as a command.

## 8. Inspect in GnoLens (40 s)

Click **Inspect in GnoLens**. Show:

- the header: `live`, creator, deployment height, storage;
- **Render**: the realm's Markdown page;
- **Source**: the files as stored on chain;
- **Functions**: `Open`, `Release`, `Refund` marked as crossing, with a
  gnokey call command;
- **State**: `escrows` (an AVL tree with its size) and `nextID`, split
  into exported and unexported.

Optionally paste the deploy transaction hash into the **Debugger**: status,
gas, the decoded `/vm.m_addpkg` message and its events.

## 9. Report (20 s)

Back in GnoForge, **Loop → Verify**, then download the **Markdown** report. The
report lists each step with its real result: the failing test, the applied
fix with its source, the retest comparison, security findings, the
transaction hash and the on-chain verification.

## Fallbacks during a live demo

- Onyx RPC down: the network card shows the error; switch to a local
  gnodev for steps 7–8 (`gnodev local .` in the project directory).
- No AI key: fix the test by hand in step 4; everything else is unchanged.
