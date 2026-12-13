import "server-only";
import type { GnoNetwork } from "./networks";

/**
 * Client for gnolang/tx-indexer's GraphQL API. Only fixed queries are sent;
 * field names follow serve/graph/schema in gnolang/tx-indexer.
 */

export interface IndexedTx {
  hash: string;
  block_height: number;
  success: boolean;
  gas_used: number;
  gas_wanted: number;
  memo: string;
  messages: { typeUrl: string; route: string; value: Record<string, unknown> }[];
  response: { error: string; log: string };
}

export const TX_FIELDS = `
  hash block_height success gas_used gas_wanted memo
  messages {
    typeUrl route
    value {
      __typename
      ... on MsgCall { caller func args send pkg_path }
      ... on MsgAddPackage { creator package { path name } }
      ... on MsgRun { caller }
      ... on BankMsgSend { from_address to_address amount }
    }
  }
  response { error log }
`;

export async function gql<T>(net: GnoNetwork, query: string, variables: Record<string, unknown>): Promise<T> {
  if (!net.indexerUrl) throw new Error(`${net.name} has no tx-indexer configured`);
  const res = await fetch(net.indexerUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (!res.ok || !body) throw new Error(`Indexer returned HTTP ${res.status}`);
  if (body.errors?.length && !body.data) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data as T;
}

// The indexer lets a message of a type it does not decode (Onyx's
// auth create_session, which most wallet transactions now carry) pass any
// type-specific message filter. Every message filter therefore also pins the
// typeUrl, and the results are checked again here.

type Msg = IndexedTx["messages"][number];
const val = (m: Msg) => (m.value ?? {}) as Record<string, unknown>;

/** Whether a message calls or deploys `pkgPath`. */
export function touchesPackage(m: Msg, pkgPath: string): boolean {
  const v = val(m);
  if (v.__typename === "MsgCall") return v.pkg_path === pkgPath;
  if (v.__typename === "MsgAddPackage") return (v.package as { path?: string } | undefined)?.path === pkgPath;
  return false;
}

/** Whether a message was sent by `address`. */
export function sentBy(m: Msg, address: string): boolean {
  const v = val(m);
  switch (v.__typename) {
    case "MsgCall":
    case "MsgRun":
      return v.caller === address;
    case "MsgAddPackage":
      return v.creator === address;
    case "BankMsgSend":
      return v.from_address === address;
    default:
      return false;
  }
}

/** Recent transactions that call or deploy a package path. */
export async function realmTransactions(net: GnoNetwork, pkgPath: string, limit = 20): Promise<IndexedTx[]> {
  const query = `query RealmTxs($path: String!, $limit: Int) {
    getTransactions(
      where: { _or: [
        { messages: { typeUrl: { eq: "exec" }, value: { MsgCall: { pkg_path: { eq: $path } } } } }
        { messages: { typeUrl: { eq: "add_package" }, value: { MsgAddPackage: { package: { path: { eq: $path } } } } } }
      ] }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { path: pkgPath, limit });
  return (d.getTransactions ?? []).filter((tx) => (tx.messages ?? []).some((m) => touchesPackage(m, pkgPath)));
}

/** Recent transactions signed by / sent from an address. */
export async function addressTransactions(net: GnoNetwork, address: string, limit = 20): Promise<IndexedTx[]> {
  const query = `query AddrTxs($addr: String!, $limit: Int) {
    getTransactions(
      where: { _or: [
        { messages: { typeUrl: { eq: "exec" }, value: { MsgCall: { caller: { eq: $addr } } } } }
        { messages: { typeUrl: { eq: "add_package" }, value: { MsgAddPackage: { creator: { eq: $addr } } } } }
        { messages: { typeUrl: { eq: "run" }, value: { MsgRun: { caller: { eq: $addr } } } } }
        { messages: { typeUrl: { eq: "send" }, value: { BankMsgSend: { from_address: { eq: $addr } } } } }
      ] }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { addr: address, limit });
  return (d.getTransactions ?? []).filter((tx) => (tx.messages ?? []).some((m) => sentBy(m, address)));
}

/** The latest successful package submissions on a network, newest first. */
export async function recentDeploys(net: GnoNetwork, limit = 25): Promise<{ path: string; creator: string; height: number; hash: string }[]> {
  const query = `query RecentDeploys($limit: Int) {
    getTransactions(
      where: { success: { eq: true }, messages: { typeUrl: { eq: "add_package" } } }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { limit });
  const out: { path: string; creator: string; height: number; hash: string }[] = [];
  for (const tx of d.getTransactions ?? []) {
    for (const m of tx.messages ?? []) {
      const v = val(m);
      if (v.__typename !== "MsgAddPackage") continue;
      const path = (v.package as { path?: string } | undefined)?.path;
      if (path) out.push({ path, creator: String(v.creator ?? ""), height: tx.block_height, hash: tx.hash });
    }
  }
  return out;
}
