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

/** Recent transactions that call or deploy a package path. */
export async function realmTransactions(net: GnoNetwork, pkgPath: string, limit = 20): Promise<IndexedTx[]> {
  const query = `query RealmTxs($path: String!, $limit: Int) {
    getTransactions(
      where: { _or: [
        { messages: { value: { MsgCall: { pkg_path: { eq: $path } } } } }
        { messages: { value: { MsgAddPackage: { package: { path: { eq: $path } } } } } }
      ] }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { path: pkgPath, limit });
  return d.getTransactions ?? [];
}

/** Recent transactions signed by / sent from an address. */
export async function addressTransactions(net: GnoNetwork, address: string, limit = 20): Promise<IndexedTx[]> {
  const query = `query AddrTxs($addr: String!, $limit: Int) {
    getTransactions(
      where: { _or: [
        { messages: { value: { MsgCall: { caller: { eq: $addr } } } } }
        { messages: { value: { MsgAddPackage: { creator: { eq: $addr } } } } }
        { messages: { value: { MsgRun: { caller: { eq: $addr } } } } }
        { messages: { value: { BankMsgSend: { from_address: { eq: $addr } } } } }
      ] }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { addr: address, limit });
  return d.getTransactions ?? [];
}
