/**
 * Network definitions. Values come from the official Gno docs
 * (docs/resources/gnoland-networks.md in gnolang/gno) and the Onyx deployment
 * files (misc/deployments/onyx.gno.land). Do not add networks from memory.
 */
export type NetworkId = "onyx" | "mainnet" | "local";

export interface GnoNetwork {
  id: NetworkId;
  name: string;
  chainId: string;
  rpcUrl: string;
  /** tx-indexer GraphQL endpoint (tx-indexer serves GraphQL at /graphql/query) */
  indexerUrl?: string;
  /** gnoweb base URL for links */
  webUrl?: string;
  faucetUrl?: string;
  /** GnoLabs never prepares write transactions on read-only networks */
  readOnly: boolean;
  /** Transactions spend real tokens: deploy and call ask for a second confirmation. */
  realFunds?: boolean;
  description: string;
}

export const NETWORKS: Record<NetworkId, GnoNetwork> = {
  onyx: {
    id: "onyx",
    name: "Onyx Testnet",
    chainId: "onyx-1",
    rpcUrl: "https://rpc.onyx.testnets.gno.land:443",
    indexerUrl: "https://indexer.onyx.testnets.gno.land/graphql/query",
    webUrl: "https://onyx.testnets.gno.land",
    faucetUrl: "https://faucet.gno.land",
    readOnly: false,
    description:
      "Current Gno.land testnet (Test17), running mainnet's code. New packages are parked as inert until the approvals oracle enables them.",
  },
  mainnet: {
    id: "mainnet",
    name: "Mainnet",
    chainId: "gnoland-1",
    rpcUrl: "https://rpc.gno.land:443",
    indexerUrl: "https://indexer.gno.land/graphql/query",
    webUrl: "https://gno.land",
    readOnly: false,
    realFunds: true,
    description:
      "Gno.land mainnet. Deployments and calls spend real GNOT and are permanent; there is no faucet. New packages are parked as inert until the approvals oracle enables them.",
  },
  local: {
    id: "local",
    name: "Local gnodev",
    chainId: "dev",
    rpcUrl: process.env.NEXT_PUBLIC_LOCAL_RPC_URL || "http://127.0.0.1:26657",
    webUrl: "http://127.0.0.1:8888",
    indexerUrl: process.env.NEXT_PUBLIC_LOCAL_INDEXER_URL || undefined,
    readOnly: false,
    description: "A local gnodev node. Only reachable when GnoLabs's server runs on the same machine.",
  },
};

export const DEFAULT_NETWORK: NetworkId = "onyx";

export function getNetwork(id: string | null | undefined): GnoNetwork {
  if (id && id in NETWORKS) return NETWORKS[id as NetworkId];
  return NETWORKS[DEFAULT_NETWORK];
}

export function isNetworkId(id: unknown): id is NetworkId {
  return typeof id === "string" && id in NETWORKS;
}

export function networkByChainId(chainId: string): GnoNetwork | undefined {
  return Object.values(NETWORKS).find((n) => n.chainId === chainId);
}
