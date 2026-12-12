# Proof of use: deploy, call, record

Reviewers want to see real use, not a claim of it: packages deployed through
the tool, transactions on those packages, and a short video of the whole
flow. GnoLabs records none of this for you and never fabricates it. Every
item below is a transaction you sign in your own wallet, on **Gno.land
mainnet** (`gnoland-1`), that anyone can look up.

For a ready-made project and a scene-by-scene recording script, see the
[Recording guide](record-proof.md): it imports the poll realm from
`/proof/gnolabs-poll.zip`, fixes a real security finding with the AI and
deploys it to mainnet.

Everything here costs real GNOT and is permanent, so rehearse each step on
Onyx first (free faucet GNOT, same code and rules), then repeat it on
mainnet. Only the mainnet transactions count as proof.

## 1. Prepare (10 minutes)

1. Install Adena and create an account (or import yours).
2. **Rehearse on Onyx.** Switch GnoLabs to *Onyx Testnet* in the top bar,
   fund the account from the faucet (`https://faucet.gno.land`), and run
   steps 2 and 3 once with the Counter template. Fix anything that does not
   go live there before spending real GNOT.
3. **Fund the mainnet account.** Mainnet has no faucet: the account needs
   GNOT you already hold (your allocation, or a transfer from someone who
   holds GNOT). Fees use the same gas price as Onyx: about 0.06 GNOT to
   deploy, about 0.01 GNOT per call. The account also pays a storage
   deposit that grows with the code size (about 0.5 GNOT for the Counter
   template on a local gnodev). Five packages and a few dozen calls fit in a
   few GNOT; the dialogs show your balance and the fee before you sign.
4. Switch GnoLabs to *Mainnet* in the top bar, check **Settings → Toolchain
   execution** says *available*, and connect Adena; let GnoLabs switch it to
   `gnoland-1`.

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
authorization box and the mainnet confirmation, and approve in Adena. Wait
for **On-chain status: live**. Check the path twice before signing: a
mainnet package can never be renamed or removed.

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

- **Showcase**: `https://gnolabs.vercel.app/showcase?network=mainnet`. Lists
  every package deployed through GnoLabs on mainnet, its status, creator,
  deploy transaction, calls and callers, read from the chain on each visit.
- For two or three packages, direct links:
  - GnoLens: `https://gnolabs.vercel.app/lens?network=mainnet&path=<package path>`
  - gnoweb: `https://gno.land/r/<address>/<name>`
  - the deploy transaction in the Debugger:
    `https://gnolabs.vercel.app/debugger?network=mainnet&hash=<hash>`
- The Markdown report from the Escrow project's **Loop** tab: it
  records the failing test, the fix, the retest and the deployment with
  their real results.

## 5. Record a 2–3 minute video

Record the screen at 1080p with your voice or captions. Use a fresh
project so nothing looks prepared in advance. One take per shot is fine;
cut the waiting.

| Time | Shot | Say / show |
|---|---|---|
| 0:00–0:10 | Landing page, then Overview | "GnoLabs: build, test, inspect and deploy Gno realms in one place." Toolchain *available*, Mainnet selected, Adena on `gnoland-1`. |
| 0:10–0:35 | GnoForge → New project → **Import your project**, drop a zip of your own package | The package is found, left-out files listed, path proposed under your address. |
| 0:35–1:00 | **Compile**, **Test** | Real `gno lint` / `gno test` output, per-test results with gas. Break one line, show the error marker, fix it. |
| 1:00–1:15 | **Security** | Findings from the static rules, labelled as a review aid. |
| 1:15–1:45 | **Deploy** → authorize → mainnet confirmation → Adena popup → approve | Hash, block, gas; status goes to **live** on mainnet. |
| 1:45–2:10 | **Call a function** → fill an argument → Adena → approve | Return value decoded from the chain; the Transactions tab now shows the call. |
| 2:10–2:25 | Open the call in the **Debugger** | Decoded message, events, gas, from the chain. |
| 2:25–2:45 | **Showcase** on mainnet | Your packages, live status, calls and callers. Click one deploy hash to show it is real. |
| 2:45–3:00 | gnoweb page of the realm on gno.land | The same realm rendered by Gno.land's own explorer, outside GnoLabs. |

Tips:

- Keep the Adena popup in the frame when you approve: it shows that you
  sign, and that GnoLabs never holds a key.
- Record the mainnet run, not the Onyx rehearsal. If the chain is slow, keep recording through the *inert → live* wait and cut
  it in editing; do not fake the status.
- Upload unlisted on YouTube or Loom and put the link next to the Showcase
  link.

## Checklist before submitting

- [ ] Every package rehearsed on Onyx first, then deployed on mainnet.
- [ ] Five or more packages on the mainnet Showcase, at least one imported.
- [ ] Every package has calls; several have callers other than you.
- [ ] The Showcase link opens on mainnet in a private window.
- [ ] Two or three direct GnoLens / gnoweb / Debugger links.
- [ ] Video of 2–3 minutes, showing import → test → deploy → call → Showcase.
- [ ] The Escrow loop report attached.
