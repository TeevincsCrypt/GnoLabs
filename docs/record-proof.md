# Recording guide: build and deploy a project with GnoLabs

A step-by-step script for a screen recording of about 6 minutes. You import
a small project that is not one of the GnoLabs templates, check it, fix a
real security finding with the AI, deploy it to Gno.land mainnet from your
own wallet, use it, and show it on chain. Every result on screen comes from
the toolchain, the AI provider or the chain. Nothing is staged.

The project is a poll realm: anyone opens a poll with 2 to 6 options, every
address votes once, and the creator closes it. Its source is in
`proof-projects/poll/` in the repository. Download it as a zip from:

**https://gnolabs.vercel.app/proof/gnolabs-poll.zip**

You don't need to unzip it: GnoLabs imports the zip directly.

## Before you record

1. **Adena** is installed, and your account holds GNOT on mainnet. Mainnet
   has no faucet. Plan on about **3 GNOT**. On a local chain the deploy
   used about 0.02 GNOT in fees plus about 1.5 GNOT of storage deposit,
   opening a poll about 0.4 GNOT, and a vote about 0.1 GNOT. Mainnet prices
   can differ, so check the numbers in each dialog before you sign.
2. **Rehearse once on Onyx** (recommended). Pick *Onyx Testnet* in the top
   bar, get free GNOT at `https://faucet.gno.land`, and run the whole script
   once. A mainnet package can never be renamed or removed, so the take that
   counts should be your second run, not your first.
3. Download `gnolabs-poll.zip` (link above) to somewhere easy to find, such
   as your Desktop.
4. Open `https://gnolabs.vercel.app/settings` and check that
   **Toolchain execution** says *available* and the AI is configured.
5. Recording setup:
   - a clean browser window with no other tabs and the bookmarks bar hidden;
   - zoom at 100–110%;
   - record at 1080p, with the Adena popup inside the recorded area (record
     the whole screen, not just one tab).

## The script

Each step lists what to click, what you'll see, and an optional line to say.

### 1. Open the workspace (10 s)

Go to `https://gnolabs.vercel.app` and click **Open workspace**.

> "This is GnoLabs, a workspace for building Gno.land realms. I'll take a
> project from a zip file to mainnet."

### 2. Pick mainnet and connect Adena (20 s)

- In the top bar, open the network menu and choose **Mainnet**.
- Click **Connect Adena** and approve in the popup.
- If GnoLabs shows **Switch Adena to Mainnet**, click it and approve.

You'll see: your address in the top bar, with the wallet on `gnoland-1`.

Connect the wallet **before** importing, so the project uses your own
address as its namespace.

### 3. Import the project (30 s)

- Open **GnoForge** in the sidebar and click **New project**.
- Choose the **Import your project** tab, click **.zip**, and pick
  `gnolabs-poll.zip`.
- GnoLabs finds one package, `poll`. The package path fills in as
  `gno.land/r/<your address>/poll`.
- Type `Poll` as the project name and click **Import project**.

> "This is my own code, not a template. GnoLabs imports it as it is and only
> sets the package path to my address."

### 4. Show the code (15 s)

Click `poll.gno` in the file tree and scroll through `CreatePoll`, `Vote`
and `Close`. Then open `poll_test.gno` to show there are tests.

### 5. Run the loop (40 s)

Click **Run loop**. It runs validate → format → compile → test → security →
inspect on the real gno toolchain.

You'll see:
- **Tests**: 5/5 passing, each with its gas.
- **Security**: one finding, *low*, **GS011 – user input stored without a
  size limit**, on `CreatePoll`. It's correct: `CreatePoll` never checks the
  total length of `options` before splitting it.

Open the finding to show the line, the explanation and the remediation.

> "Everything compiles and the tests pass, but the security scan found a
> real issue: one input has no size limit."

### 6. Fix it with the AI (60 s)

- Click **AI** in the toolbar to open the assistant.
- Switch it to **Generate code** and paste:

  ```
  In CreatePoll, reject the options string if it is longer than 400 bytes, before parsing it, with a clear panic message. This fixes security finding GS011. Do not change anything else.
  ```

  Send it (Ctrl+Enter, or Cmd+Enter on Mac).
- The AI's answer opens as a **proposal**: a diff you review before anything
  changes. If you close it, **Review changes** in the AI panel reopens it.
- Read the diff on camera. If it only adds the length check (and maybe a
  constant), click **Apply 1 file**; GnoLabs saves a snapshot first. If it
  changes anything else, click **Discard**: that's part of the point, you
  decide.

> "The AI proposes. Nothing changes until I review the diff and accept it."

**If the AI's change isn't right, or the AI is unavailable**, make the fix by
hand. In `poll.gno`, add this to the `const` block:

```go
	maxOptionsLen  = 400
```

and in `CreatePoll`, just before `opts := parseOptions(options)`:

```go
	if len(options) > maxOptionsLen {
		panic(ufmt.Sprintf("options too long: %d > %d bytes", len(options), maxOptionsLen))
	}
```

Save with Ctrl+S (Cmd+S on Mac). This exact fix was checked: lint is clean,
the 5 tests pass, and the scan reports 0 findings.

### 7. Check it again (30 s)

Click **Run loop** again.

You'll see: **Tests** 5/5 and **Security** 0 findings. The **Loop & report**
tab shows both runs.

### 8. Deploy to mainnet (60 s)

Click **Deploy**. Walk through the dialog:
- the package path `gno.land/r/<your address>/poll`, checked as free;
- the fee, worked out from the chain's gas price, and your balance;
- lint and tests rerun as a gate before signing.

Tick **both** boxes: the authorization box and the mainnet real-funds
confirmation. Read the path once more, then click **Review & sign in
Adena** and approve in the popup.

You'll see: the real transaction hash, the block and the gas used, then the
on-chain status changing to **live**.

> "Signed in my own wallet. GnoLabs never sees my key. This is now on
> Gno.land mainnet, permanently."

### 9. Use it: open a poll and vote (60 s)

- Click **Call a function**. GnoLens opens on the **Functions** tab.
- Next to `CreatePoll`, click **Call** and fill in:
  - `question`: `Which Gno feature do you use most?`
  - `options`: `Realms|Packages|Render|All of them`
- Tick both boxes (the authorization and the mainnet confirmation), click
  **Review & sign in Adena**, and approve. The result
  shows **Returned** `1`, the new poll's id.
- Click **Call** next to `Vote`, with `id` `1` and `option` `1`. Sign and
  approve.

### 10. See the result on chain (30 s)

- In GnoLens, open the **Render** tab, type `1` in the `Render("…")` box and
  click **Render**. The poll shows its options as bars, with your vote
  counted. An empty box lists all polls.
- Open the **Transactions** tab: the deploy and your two calls are there.

### 11. Showcase (20 s)

Open `https://gnolabs.vercel.app/showcase?network=mainnet`. Your poll package
is listed with your address as creator, its deploy transaction and its calls.
The indexer can take a minute to catch up; refresh if it isn't there yet.

> "The Showcase is read live from the chain: every package deployed through
> GnoLabs, with its real transactions."

### 12. Close on gno.land itself (15 s)

Open `https://gno.land/r/<your address>/poll:1` in a new tab. It's the same
poll, rendered by gno.land's own site, independent of GnoLabs.

> "Built, tested, fixed, deployed and used, all from GnoLabs. That's the
> loop."

## After recording

- Send the package path and the deploy transaction hash, and they go into
  [Proof of use](proof.md).
- Share the poll link and ask other people to vote from their own wallets.
  The Showcase counts distinct callers, and real people using it is the
  strongest proof. Don't vote from extra wallets of your own to pad the
  numbers; anyone can see who called what.
- If you want, open a second poll later, or `Close` the first one once it has
  votes.
