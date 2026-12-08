import "server-only";
import type { GnoNetwork } from "./networks";

/**
 * JSON-RPC client for tm2 / gno.land nodes. Shapes follow
 * docs/resources/rpc-endpoints.md and were checked against a live node:
 * int64 values are strings, byte arrays are base64, and abci_query errors sit
 * at result.response.ResponseBase.Error with an HTTP 200.
 */

export class RpcError extends Error {
  constructor(
    message: string,
    public readonly kind: "network" | "rpc" | "abci" | "timeout" | "not_found",
    public readonly detail?: unknown,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = Number(process.env.GNOSTUDIO_RPC_TIMEOUT_MS || 12_000);

export async function rpcCall<T>(net: GnoNetwork, method: string, params: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(net.rpcUrl.replace(/\/$/, "") + "/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const err = e as Error;
    if (err.name === "TimeoutError") throw new RpcError(`${net.name} RPC did not answer within ${TIMEOUT_MS} ms`, "timeout");
    throw new RpcError(`Cannot reach ${net.name} RPC (${net.rpcUrl}): ${err.message}`, "network");
  }
  const text = await res.text();
  let body: { result?: T; error?: { code: number; message: string; data?: string } };
  try {
    body = JSON.parse(text);
  } catch {
    throw new RpcError(`${net.name} RPC returned HTTP ${res.status} with a non-JSON body`, "network", text.slice(0, 300));
  }
  if (body.error) {
    const msg = [body.error.message, body.error.data].filter(Boolean).join(": ");
    if (/Could not find tx result/i.test(msg)) throw new RpcError("Transaction not found", "not_found", body.error);
    throw new RpcError(msg || `RPC error ${body.error.code}`, "rpc", body.error);
  }
  if (body.result === undefined) throw new RpcError("RPC response had no result", "rpc");
  return body.result;
}

// ---------- node ----------

export interface NodeStatus {
  network: string;
  /** node_info.version: constant across chains (tm2 protocol), identifies no release */
  version: string;
  /** the release the node runs (/status build_version), when the node reports it */
  buildVersion?: string;
  moniker: string;
  latestBlockHeight: string;
  latestBlockTime: string;
  catchingUp: boolean;
  txIndex?: string;
}

export async function getStatus(net: GnoNetwork): Promise<NodeStatus> {
  const r = await rpcCall<{
    node_info: { network: string; version: string; moniker: string; build_version?: string; other?: { tx_index?: string; build_version?: string } };
    sync_info: { latest_block_height: string; latest_block_time: string; catching_up: boolean };
    build_version?: string;
  }>(net, "status");
  return {
    network: r.node_info.network,
    version: r.node_info.version,
    buildVersion: r.build_version || r.node_info.build_version || r.node_info.other?.build_version || undefined,
    moniker: r.node_info.moniker,
    latestBlockHeight: r.sync_info.latest_block_height,
    latestBlockTime: r.sync_info.latest_block_time,
    catchingUp: r.sync_info.catching_up,
    txIndex: r.node_info.other?.tx_index,
  };
}

// ---------- abci_query ----------

export interface AbciResult {
  ok: boolean;
  data: string; // decoded UTF-8
  errorType?: string;
  errorMessage?: string;
}

interface RawAbci {
  response: {
    ResponseBase: { Error: null | { "@type": string; value?: string }; Data: string | null; Log: string; Info: string };
  };
}

export function base64Encode(s: string): string {
  return Buffer.from(s, "utf8").toString("base64");
}

export function base64Decode(s: string | null | undefined): string {
  return s ? Buffer.from(s, "base64").toString("utf8") : "";
}

/** Extracts the human message from a tm2 error log ("... - package not found: x"). */
export function messageFromLog(log: string, fallback?: string): string {
  if (!log) return fallback ?? "";
  const traces = /Msg Traces:\s*\n\s*\d+\s+\S+ - ([^\n]+)/.exec(log);
  if (traces) return traces[1].trim();
  const data = /Data: [\w.&]*\{format:"([^"]+)"/.exec(log);
  if (data) return data[1];
  return log.split("\n").find((l) => l.trim() && !l.includes("--= Error =--"))?.trim() ?? fallback ?? log;
}

export async function abciQuery(net: GnoNetwork, path: string, data = ""): Promise<AbciResult> {
  const r = await rpcCall<RawAbci>(net, "abci_query", { path, data: base64Encode(data) });
  const rb = r.response.ResponseBase;
  if (rb.Error) {
    const t = rb.Error["@type"];
    return {
      ok: false,
      data: "",
      errorType: t,
      errorMessage: rb.Error.value || messageFromLog(rb.Log, t),
    };
  }
  return { ok: true, data: base64Decode(rb.Data) };
}

// ---------- vm helpers ----------

export const vm = {
  render: (net: GnoNetwork, pkgPath: string, path = "") => abciQuery(net, "vm/qrender", `${pkgPath}:${path}`),
  file: (net: GnoNetwork, pathOrDir: string) => abciQuery(net, "vm/qfile", pathOrDir),
  funcs: (net: GnoNetwork, pkgPath: string) => abciQuery(net, "vm/qfuncs", pkgPath),
  eval: (net: GnoNetwork, pkgPath: string, expr: string) => abciQuery(net, "vm/qeval", `${pkgPath}.${expr}`),
  pkgJson: (net: GnoNetwork, pkgPath: string) => abciQuery(net, "vm/qpkg_json", pkgPath),
  objectJson: (net: GnoNetwork, oid: string) => abciQuery(net, "vm/qobject_json", oid),
  pkgMeta: (net: GnoNetwork, pkgPath: string) => abciQuery(net, "vm/qpkgmeta_json", pkgPath),
  storage: (net: GnoNetwork, pkgPath: string) => abciQuery(net, "vm/qstorage", pkgPath),
  doc: (net: GnoNetwork, pkgPath: string) => abciQuery(net, "vm/qdoc", pkgPath),
  paths: (net: GnoNetwork, prefix: string, limit = 100) => abciQuery(net, `vm/qpaths?limit=${limit}`, prefix),
};

export async function gasPrice(net: GnoNetwork): Promise<{ gas: string; price: string } | null> {
  const r = await abciQuery(net, "auth/gasprice");
  if (!r.ok) return null;
  try {
    return JSON.parse(r.data);
  } catch {
    return null;
  }
}

export async function account(net: GnoNetwork, address: string): Promise<{ coins?: string; sequence?: string; accountNumber?: string } | null> {
  const r = await abciQuery(net, `auth/accounts/${address}`);
  if (!r.ok || !r.data || r.data === "null") return null;
  try {
    const j = JSON.parse(r.data) as { BaseAccount?: { coins?: string; sequence?: string; account_number?: string } };
    return { coins: j.BaseAccount?.coins, sequence: j.BaseAccount?.sequence, accountNumber: j.BaseAccount?.account_number };
  } catch {
    return null;
  }
}

// ---------- blocks & transactions ----------

export interface RawDeliverTx {
  ResponseBase: {
    Error: null | { "@type": string; value?: string };
    Data: string | null;
    Events: unknown[] | null;
    Log: string;
    Info: string;
  };
  GasWanted: string;
  GasUsed: string;
}

export interface RawTxResponse {
  hash: string;
  height: string;
  index: number;
  tx_result: RawDeliverTx;
  tx: string;
}

/** Accepts base64 (standard) or 64-char hex (optionally 0x-prefixed) and returns base64. */
export function normalizeTxHash(input: string): string | null {
  const s = input.trim();
  const hex = s.replace(/^0x/i, "");
  if (/^[0-9a-fA-F]{64}$/.test(hex)) return Buffer.from(hex, "hex").toString("base64");
  if (/^[A-Za-z0-9+/]{43}=$/.test(s)) return s;
  // URL-safe base64
  if (/^[A-Za-z0-9_-]{43}=?$/.test(s)) return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("base64");
  return null;
}

export function hashToHex(b64: string): string {
  return Buffer.from(b64, "base64").toString("hex");
}

export async function getTx(net: GnoNetwork, hashB64: string): Promise<RawTxResponse> {
  return rpcCall<RawTxResponse>(net, "tx", { hash: hashB64 });
}

export async function getBlockTime(net: GnoNetwork, height: string): Promise<string | undefined> {
  try {
    const r = await rpcCall<{ block_meta?: { header?: { time?: string } }; block?: { header?: { time?: string } } }>(net, "block", { height });
    return r.block_meta?.header?.time ?? r.block?.header?.time;
  } catch {
    return undefined;
  }
}
