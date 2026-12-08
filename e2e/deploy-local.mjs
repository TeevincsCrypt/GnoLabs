// Drives the deploy dialog with a test wallet. The wallet implements the
// injected Adena methods GnoStudio calls; its DoContract signs and broadcasts
// the real addpkg transaction with gnokey against a local gnodev node.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, createProject, localContext } from "./common.mjs";

const GNOKEY = process.env.GNOKEY || "gnokey";
const GNOKEY_HOME = process.env.GNOKEY_HOME;
const KEY = process.env.KEY_NAME || "test1";
const RPC = process.env.LOCAL_RPC || "http://127.0.0.1:26657";
const ADDR = process.env.KEY_ADDRESS || "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"; // gnodev's test1

async function sign(params) {
  const msg = params.messages[0];
  if (msg.type !== "/vm.m_addpkg") throw new Error(`unexpected message ${msg.type}`);
  const dir = mkdtempSync(join(tmpdir(), "wallet-"));
  for (const f of msg.value.package.files) writeFileSync(join(dir, f.name), f.body);
  const args = ["maketx", "addpkg", "-pkgdir", dir, "-pkgpath", msg.value.package.path, "-gas-fee", `${params.gasFee}ugnot`,
    "-gas-wanted", String(params.gasWanted), "-broadcast", "-chainid", params.networkInfo.chainId, "-remote", RPC,
    ...(GNOKEY_HOME ? ["-home", GNOKEY_HOME] : []), "-insecure-password-stdin", KEY];
  const out = execFileSync(GNOKEY, args, { input: "\n" }).toString();
  const hash = /TX HASH:\s+(\S+)/.exec(out)[1];
  const r = await fetch(RPC, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tx", params: { hash } }) }).then((x) => x.json());
  return { check_tx: r.result.tx_result, deliver_tx: r.result.tx_result, hash, height: r.result.height };
}

const { browser, ctx } = await localContext();
const calls = [];
await ctx.exposeFunction("__walletSign", sign);
await ctx.exposeFunction("__walletLog", (s) => calls.push(s));
await ctx.addInitScript((addr) => {
  let chainId = "onyx-1";
  const known = new Set(["onyx-1"]);
  const ok = (data, type) => ({ code: 0, status: "success", type, message: "", data });
  window.adena = {
    AddEstablish: async () => (__walletLog("AddEstablish"), ok({}, "CONNECTION_SUCCESS")),
    GetAccount: async () => ok({ accountNumber: "0", address: addr, coins: "", chainId, sequence: "0", status: "ACTIVE", publicKey: null }, "GET_ACCOUNT"),
    GetNetwork: async () => ok({ chainId, networkName: chainId, addressPrefix: "g", rpcUrl: "", indexerUrl: null }, "GET_NETWORK"),
    SwitchNetwork: async (id) => {
      __walletLog(`SwitchNetwork ${id}`);
      if (!known.has(id)) return { code: 4000, status: "failure", type: "UNADDED_NETWORK", message: "", data: {} };
      chainId = id;
      return ok({ chainId: id }, "SWITCH_NETWORK_SUCCESS");
    },
    AddNetwork: async (n) => (__walletLog(`AddNetwork ${n.chainId}`), known.add(n.chainId), ok({}, "ADD_NETWORK_SUCCESS")),
    DoContract: async (params) => ok(await __walletSign(params), "TRANSACTION_SUCCESS"),
    On: () => {},
  };
}, ADDR);

const page = await ctx.newPage();
const name = `deploy${Date.now() % 100000}`;
await createProject(page, "Counter Realm", name);
await page.getByRole("button", { name: "Deploy", exact: true }).click();
const dlg = page.getByRole("dialog");
await dlg.getByRole("button", { name: "Connect Adena" }).click();
await dlg.getByRole("button", { name: /Switch Adena to/ }).click();
check(calls.join(",") === "AddEstablish,SwitchNetwork dev,AddNetwork dev,SwitchNetwork dev", "wrong network detected, network added and switched");
await page.waitForFunction(() => !/Pre-deploy checks are running/.test(document.querySelector("[role=dialog]").innerText), null, { timeout: 90000 });
check((await dlg.locator("#pkgpath").inputValue()) === `gno.land/r/${ADDR}/${name}`, "path defaults to the signer's namespace");
const signButton = dlg.getByRole("button", { name: /sign in Adena/ });
check(await signButton.isDisabled(), "signing needs explicit authorization");
await dlg.locator("input[type=checkbox]").check();
await signButton.click();
await page.waitForFunction(() => /Inspect in/.test(document.querySelector("[role=dialog]")?.innerText || ""), null, { timeout: 120000 });
await page.waitForFunction(() => /On-chain status\s*live/i.test(document.querySelector("[role=dialog]")?.innerText || ""), null, { timeout: 120000 });
const text = await dlg.innerText();
check(/Transaction committed/.test(text), "transaction committed");
check(/Tx hash\s*\S{44}/.test(text), "real transaction hash shown");
check(/On-chain status\s*live/i.test(text), "package reported live");
await browser.close();
