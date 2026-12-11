"use client";
/**
 * Adena browser-extension integration through the injected `window.adena`
 * object. Method names and payload shapes follow the type definitions in
 * @adena-wallet/sdk 0.1.3 (AdenaWallet). GnoLabs never sees keys: Adena
 * shows every transaction to the user, who approves or rejects it there.
 */

export interface AdenaResponse<D = unknown> {
  code: number;
  status: "success" | "failure";
  type: string;
  message: string;
  data: D;
}

export interface AdenaAccount {
  accountNumber: string;
  address: string;
  coins: string;
  chainId: string;
  sequence: string;
  status: string;
  publicKey: { "@type": string; value: string } | null;
}

export interface AdenaNetworkInfo {
  chainId: string;
  networkName: string;
  addressPrefix: string;
  rpcUrl: string;
  indexerUrl: string | null;
}

export interface DeliverTx {
  ResponseBase: { Error: Record<string, string> | null; Data: string | null; Events: unknown; Log: string; Info: string };
  GasWanted: string;
  GasUsed: string;
}

export interface BroadcastTxCommitResult {
  check_tx: DeliverTx;
  deliver_tx: DeliverTx;
  hash: string;
  height: string;
}

export interface AddPackageMessage {
  type: "/vm.m_addpkg";
  value: {
    creator: string;
    package: { name: string; path: string; files: { name: string; body: string }[] };
    send: string;
    max_deposit: string;
  };
}

/** MsgCall, as MsgCallMessage in @adena-wallet/sdk 0.1.3 (MsgCall in gno-js-client's vm proto). */
export interface CallMessage {
  type: "/vm.m_call";
  value: { caller: string; send: string; max_deposit: string; pkg_path: string; func: string; args: string[] };
}

interface InjectedAdena {
  version?: string;
  AddEstablish(name: string, chainIds?: string | string[]): Promise<AdenaResponse<Record<string, never>>>;
  GetAccount(): Promise<AdenaResponse<AdenaAccount>>;
  GetNetwork(): Promise<AdenaResponse<AdenaNetworkInfo>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse<{ chainId: string }>>;
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse<unknown>>;
  DoContract(
    params: { messages: (AddPackageMessage | CallMessage)[]; gasFee: number; gasWanted: number; memo?: string; networkInfo?: { chainId: string; rpcUrl: string } },
    options?: { withNotification?: boolean; isVisibleResult?: boolean },
  ): Promise<AdenaResponse<BroadcastTxCommitResult>>;
  On(event: "changedAccount" | "changedNetwork", fn: (v: string) => void): void;
}

export const ADENA_INSTALL_URL = "https://www.adena.app";

export function getAdena(): InjectedAdena | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { adena?: InjectedAdena }).adena;
}

/** The extension injects its object after page load; wait briefly for it. */
export async function waitForAdena(timeoutMs = 1500): Promise<InjectedAdena | undefined> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const a = getAdena();
    if (a) return a;
    await new Promise((r) => setTimeout(r, 100));
  }
  return getAdena();
}

export class WalletError extends Error {
  constructor(message: string, public readonly type?: string) {
    super(message);
  }
}

function ok<D>(r: AdenaResponse<D>, what: string): D {
  if (r.status !== "success") throw new WalletError(r.message || `${what} failed (${r.type})`, r.type);
  return r.data;
}

export async function connect(appName: string): Promise<void> {
  const a = getAdena();
  if (!a) throw new WalletError("Adena is not installed in this browser.");
  const r = await a.AddEstablish(appName);
  if (r.status !== "success" && r.type !== "ALREADY_CONNECTED") throw new WalletError(r.message || "Connection was not approved.", r.type);
}

export async function getAccount(): Promise<AdenaAccount | null> {
  const a = getAdena();
  if (!a) return null;
  const r = await a.GetAccount();
  if (r.status !== "success") {
    if (r.type === "WALLET_LOCKED") throw new WalletError("Adena is locked. Unlock it and try again.", r.type);
    return null;
  }
  return r.data;
}

export async function getNetwork(): Promise<AdenaNetworkInfo | null> {
  const a = getAdena();
  if (!a) return null;
  const r = await a.GetNetwork();
  return r.status === "success" ? r.data : null;
}

export async function switchNetwork(net: { chainId: string; name: string; rpcUrl: string }): Promise<void> {
  const a = getAdena();
  if (!a) throw new WalletError("Adena is not installed.");
  const r = await a.SwitchNetwork(net.chainId);
  if (r.status === "success" || r.type === "REDUNDANT_CHANGE_REQUEST") return;
  if (r.type === "UNADDED_NETWORK") {
    ok(await a.AddNetwork({ chainId: net.chainId, chainName: net.name, rpcUrl: net.rpcUrl }), "Adding the network");
    const again = await a.SwitchNetwork(net.chainId);
    if (again.status === "success" || again.type === "REDUNDANT_CHANGE_REQUEST") return;
    throw new WalletError(again.message || "Switching network failed.", again.type);
  }
  throw new WalletError(r.message || "Switching network failed.", r.type);
}

export function onWalletChange(fn: () => void) {
  const a = getAdena();
  if (!a) return;
  try {
    a.On("changedAccount", () => fn());
    a.On("changedNetwork", () => fn());
  } catch {
    // older extensions may not support events
  }
}

/**
 * Asks Adena to sign and broadcast an addpkg transaction. Adena opens its own
 * approval window; nothing is signed unless the user approves there.
 */
export async function addPackage(params: {
  creator: string;
  pkgName: string;
  pkgPath: string;
  files: { path: string; content: string }[];
  gasWanted: number;
  gasFee: number;
  network: { chainId: string; rpcUrl: string };
  memo?: string;
}): Promise<BroadcastTxCommitResult> {
  const a = getAdena();
  if (!a) throw new WalletError("Adena is not installed.");
  const msg: AddPackageMessage = {
    type: "/vm.m_addpkg",
    value: {
      creator: params.creator,
      package: { name: params.pkgName, path: params.pkgPath, files: params.files.map((f) => ({ name: f.path, body: f.content })) },
      send: "",
      max_deposit: "",
    },
  };
  const r = await a.DoContract(
    { messages: [msg], gasWanted: params.gasWanted, gasFee: params.gasFee, memo: params.memo, networkInfo: params.network },
    { withNotification: true, isVisibleResult: true },
  );
  return ok(r, "The transaction");
}

/**
 * Asks Adena to sign and broadcast a MsgCall to a crossing function. As with
 * addPackage, nothing is signed unless the user approves in Adena.
 */
export async function callFunction(params: {
  caller: string;
  pkgPath: string;
  func: string;
  args: string[];
  /** coins sent with the call, e.g. "1000000ugnot"; empty for none */
  send: string;
  gasWanted: number;
  gasFee: number;
  network: { chainId: string; rpcUrl: string };
  memo?: string;
}): Promise<BroadcastTxCommitResult> {
  const a = getAdena();
  if (!a) throw new WalletError("Adena is not installed.");
  const msg: CallMessage = {
    type: "/vm.m_call",
    value: { caller: params.caller, send: params.send, max_deposit: "", pkg_path: params.pkgPath, func: params.func, args: params.args },
  };
  const r = await a.DoContract(
    { messages: [msg], gasWanted: params.gasWanted, gasFee: params.gasFee, memo: params.memo, networkInfo: params.network },
    { withNotification: true, isVisibleResult: true },
  );
  // A failure that still carries a hash was included in a block: show it as a failed transaction.
  if (r.status !== "success" && (r.data as Partial<BroadcastTxCommitResult> | undefined)?.hash) return r.data;
  return ok(r, "The transaction");
}
