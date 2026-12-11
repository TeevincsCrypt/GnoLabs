# Proof of use: deploy, call, record

Reviewers want to see real use, not a claim of it: packages deployed through
the tool, transactions on those packages, and a short video of the whole
flow. GnoLabs records none of this for you and never fabricates it. Every
item below is a transaction you sign in your own wallet, on Onyx, that
anyone can look up.

## 1. Prepare (10 minutes)

1. Install Adena, create an account, switch it to Onyx (`onyx-1`).
2. Fund it from the faucet (`https://faucet.gno.land`). A deployment's fee
   is about 0.06 GNOT, and the account also pays a storage deposit that
   grows with the code size (about 0.5 GNOT for the Counter template on a
   local gnodev). A call costs about 0.01 GNOT plus any storage it adds.
   The deploy and call dialogs show your balance and the fee before you
   sign.
3. Open GnoLabs, check **Settings → Toolchain execution** says *available*,
   and connect Adena from the top bar.

## 2. Deploy several real projects

Aim for five or more packages, each under your own namespace
(`gno.land/r/<your g1 address>/…`). Mix them:

| # | Project | How | Why it matters |
|---|---|---|---|
| 1 | Counter | Template, deployed as is | The simplest end-to-end run. |
| 2 | Guestbook or Community Board | Template, with your own change (a field, a limit, a Render tweak) | Shows editing, compiling and testing, not only clicking. |
| 3 | Escrow | Template, after the loop: break a check, Fix with AI, Retest | Shows the AI fix reviewed as a diff and retested. |
| 4 | Your own package | **New project → Import your project** (.zip, folder or files) | Shows GnoLabs works on code it did not provide. |
| 5 | A package from another developer | Import their repository's zip (with their permission), deploy under your namespace | Shows several developers' code, not one template set. |

For each: run the loop (compile, test, security), then **Deploy**, tick the
authorization box and approve in Adena. Wait for **On-chain status: live**.

Better still, ask two or three other Gno developers to deploy their own
project through GnoLabs from their own wallets. The Showcase counts distinct
creators and callers, and other people using the tool is the strongest
proof there is.

## 3. Give each package transactions

The criticism *"the contract has no transactions"* is answered by calls.
From the deploy result, click **Call a function** (or open the package in
GnoLens → Functions) and call each realm a few times:

- Counter: `Increment` a few times, then `Decrement`.
- Guestbook: `Sign` with a message (once per address, so ask friends to sign
  too).
- Community Board: `CreatePost`, then `AddReply` and `Upvote` on it.
- Escrow: `Open` with a seller address and coins attached in *Send coins*,
  then `Release` it.
- Your own package: exercise its main functions.

Ask friends to call them too, from their wallets: the Showcase's *Callers*
column counts distinct addresses. Do not script calls from one wallet to
inflate the numbers; reviewers can see who called what.

## 4. Link the evidence

Put these in your submission:

- **Showcase**: `https://gnolabs.vercel.app/showcase?network=onyx`. Lists
  every package deployed through GnoLabs on Onyx, its status, creator,
  deploy transaction, calls and callers, read from the chain on each visit.
- For two or three packages, direct links:
  - GnoLens: `https://gnolabs.vercel.app/lens?network=onyx&path=<package path>`
  - gnoweb: `https://onyx.testnets.gno.land/r/<address>/<name>`
  - the deploy transaction in the Debugger:
    `https://gnolabs.vercel.app/debugger?network=onyx&hash=<hash>`
- The Markdown report from the Escrow project's **Loop** tab: it
  records the failing test, the fix, the retest and the deployment with
  their real results.

## 5. Record a 2–3 minute video

Record the screen at 1080p with your voice or captions. Use a fresh
project so nothing looks prepared in advance. One take per shot is fine;
cut the waiting.

| Time | Shot | Say / show |
|---|---|---|
| 0:00–0:10 | Landing page, then Overview | "GnoLabs: build, test, inspect and deploy Gno realms in one place." Toolchain *available*, Onyx connected. |
| 0:10–0:35 | GnoForge → New project → **Import your project**, drop a zip of your own package | The package is found, left-out files listed, path proposed under your address. |
| 0:35–1:00 | **Compile**, **Test** | Real `gno lint` / `gno test` output, per-test results with gas. Break one line, show the error marker, fix it. |
| 1:00–1:15 | **Security** | Findings from the static rules, labelled as a review aid. |
| 1:15–1:45 | **Deploy** → authorize → Adena popup → approve | Hash, block, gas; status goes to **live**. |
| 1:45–2:10 | **Call a function** → fill an argument → Adena → approve | Return value decoded from the chain; the Transactions tab now shows the call. |
| 2:10–2:25 | Open the call in the **Debugger** | Decoded message, events, gas, from the chain. |
| 2:25–2:45 | **Showcase** on Onyx | Your packages, live status, calls and callers. Click one deploy hash to show it is real. |
| 2:45–3:00 | gnoweb page of the realm | The same realm rendered by Gno.land's own explorer, outside GnoLabs. |

Tips:

- Keep the Adena popup in the frame when you approve: it shows that you
  sign, and that GnoLabs never holds a key.
- If Onyx is slow, keep recording through the *inert → live* wait and cut
  it in editing; do not fake the status.
- Upload unlisted on YouTube or Loom and put the link next to the Showcase
  link.

## Checklist before submitting

- [ ] Five or more packages on the Showcase, at least one imported.
- [ ] Every package has calls; several have callers other than you.
- [ ] The Showcase link opens on Onyx in a private window.
- [ ] Two or three direct GnoLens / gnoweb / Debugger links.
- [ ] Video of 2–3 minutes, showing import → test → deploy → call → Showcase.
- [ ] The Escrow loop report attached.
