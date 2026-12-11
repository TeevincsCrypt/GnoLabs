// A test wallet for the browser checks. It implements the injected Adena
// methods GnoLabs calls; DoContract signs and broadcasts the real
// transaction with gnokey against a local gnodev node, memo included.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const GNOKEY = process.env.GNOKEY || "gnokey";
const GNOKEY_HOME = process.env.GNOKEY_HOME;
const KEY = process.env.KEY_NAME || "test1";
export const RPC = process.env.LOCAL_RPC || "http://127.0.0.1:26657";
export const ADDR = process.env.KEY_ADDRESS || "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"; // gnodev's test1

async function sign(params) {
  const msg = params.messages[0];
  const common = ["-gas-fee", `${params.gasFee}ugnot`, "-gas-wanted", String(params.gasWanted), ...(params.memo ? ["-memo", params.memo] : []),
    "-broadcast", "-chainid", params.networkInfo.chainId, "-remote", RPC, ...(GNOKEY_HOME ? ["-home", GNOKEY_HOME] : []), "-insecure-password-stdin", KEY];
  let args;
  if (msg.type === "/vm.m_addpkg") {
    const dir = mkdtempSync(join(tmpdir(), "wallet-"));
    for (const f of msg.value.package.files) writeFileSync(join(dir, f.name), f.body);
    args = ["maketx", "addpkg", "-pkgdir", dir, "-pkgpath", msg.value.package.path, ...common];
  } else if (msg.type === "/vm.m_call") {
    const v = msg.value;
    args = ["maketx", "call", "-pkgpath", v.pkg_path, "-func", v.func, ...v.args.flatMap((a) => ["-args", a]), ...(v.send ? ["-send", v.send] : []), ...common];
  } else {
    throw new Error(`unexpected message ${msg.type}`);
  }
  let out;
  try {
    out = execFileSync(GNOKEY, args, { input: "\n" }).toString();
  } catch (e) {
    if (e.code === "ENOENT") throw new Error(`gnokey not found (${GNOKEY}); set GNOKEY to its path`);
    // gnokey exits non-zero when the chain rejects the transaction; it still prints the hash.
    out = `${e.stdout ?? ""}${e.stderr ?? ""}`;
  }
  const hash = /TX HASH:[ \t]*(\S+)/.exec(out)?.[1];
  if (!hash) {
    // Refused before inclusion (no block, no hash): report the node's error.
    const data = /Data:\s*(.+)/.exec(out)?.[1] ?? out.slice(0, 300);
    return { refused: data.trim() || "refused by the node" };
  }
  const r = await fetch(RPC, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tx", params: { hash } }) }).then((x) => x.json());
  return { check_tx: r.result.tx_result, deliver_tx: r.result.tx_result, hash, height: r.result.height };
}

/** Installs the wallet in every page of `ctx`. Returns the list of wallet calls made so far. */
export async function installTestWallet(ctx, { startChainId = "onyx-1" } = {}) {
  const calls = [];
  await ctx.exposeFunction("__walletSign", sign);
  await ctx.exposeFunction("__walletLog", (s) => calls.push(s));
  await ctx.addInitScript(({ addr, startChainId }) => {
    let chainId = startChainId;
    const known = new Set(["onyx-1", startChainId]);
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
      DoContract: async (params) => {
        __walletLog(`DoContract ${params.messages[0].type} memo=${params.memo ?? ""}`);
        const r = await __walletSign(params);
        if ("refused" in r) return { code: 4001, status: "failure", type: "TRANSACTION_FAILED", message: r.refused, data: {} };
        return ok(r, "TRANSACTION_SUCCESS");
      },
      On: () => {},
    };
  }, { addr: ADDR, startChainId });
  return calls;
}
