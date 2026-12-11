import "server-only";
import { gql, realmTransactions, TX_FIELDS, type IndexedTx } from "./indexer";
import { vm } from "./rpc";
import type { GnoNetwork } from "./networks";
import { DEPLOY_MEMO } from "../forge/deploy";

/**
 * Packages deployed through GnoLabs, found on chain. GnoLabs puts a fixed memo
 * on every MsgAddPackage it prepares, so the tx-indexer can list
 * those transactions; status and activity come from the chain and the
 * indexer for each package. Nothing here is curated or stored.
 */

/** Memos GnoLabs deployments carry: the current one, and the one used before the product was renamed. */
export const DEPLOY_MEMOS = [DEPLOY_MEMO, "Deployed with GnoStudio"] as const;
const MAX_PACKAGES = 40;
const ACTIVITY_LIMIT = 100;
const TTL_MS = 60_000;

export interface ShowcaseEntry {
  pkgPath: string;
  creator: string;
  deployTx: string;
  deployHeight: number;
  /** vm/qpkgmeta_json status: live, inert, ... */
  status?: string;
  /** successful MsgCall transactions to the package (from the indexer) */
  calls: number;
  /** true when there may be more calls than counted */
  callsCapped: boolean;
  callers: number;
  lastHeight: number;
  error?: string;
}

export interface Showcase {
  networkId: string;
  entries: ShowcaseEntry[];
  totals: { packages: number; calls: number; developers: number };
  /** more deployments exist than were examined */
  truncated: boolean;
  generatedAt: number;
}

const cache = new Map<string, { at: number; value: Promise<Showcase> }>();

/** Cached for a minute; `fresh` (the Refresh button) reads the chain again. */
export function showcase(net: GnoNetwork, opts: { fresh?: boolean } = {}): Promise<Showcase> {
  const hit = cache.get(net.id);
  if (!opts.fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = build(net);
  cache.set(net.id, { at: Date.now(), value });
  value.catch(() => cache.delete(net.id));
  return value;
}

async function deployTransactions(net: GnoNetwork): Promise<IndexedTx[]> {
  const memos = DEPLOY_MEMOS.map((m) => `{ memo: { eq: ${JSON.stringify(m)} } }`).join("\n");
  const query = `query GnoLabsDeploys($limit: Int) {
    getTransactions(
      where: { _and: [ { success: { eq: true } } { _or: [ ${memos} ] } ] }
      order: { heightAndIndex: DESC }
      limit: $limit
    ) { ${TX_FIELDS} }
  }`;
  const d = await gql<{ getTransactions: IndexedTx[] | null }>(net, query, { limit: 500 });
  return d.getTransactions ?? [];
}

/** Packages created by successful deploy transactions, newest deployment first. */
export function packagesFrom(txs: IndexedTx[]): Pick<ShowcaseEntry, "pkgPath" | "creator" | "deployTx" | "deployHeight">[] {
  const seen = new Map<string, Pick<ShowcaseEntry, "pkgPath" | "creator" | "deployTx" | "deployHeight">>();
  for (const tx of txs) {
    if (!tx.success) continue;
    for (const m of tx.messages ?? []) {
      const v = m.value as { creator?: string; package?: { path?: string } };
      const path = v?.package?.path;
      // Only MsgAddPackage carries a package; a deploy memo on other messages is ignored.
      if (!path || seen.has(path)) continue;
      seen.set(path, { pkgPath: path, creator: v.creator ?? "", deployTx: tx.hash, deployHeight: tx.block_height });
    }
  }
  return [...seen.values()].sort((a, b) => b.deployHeight - a.deployHeight);
}

/** Successful calls to `pkgPath` among a package's indexed transactions. */
export function activityOf(pkgPath: string, txs: IndexedTx[]): { calls: number; callers: number; lastHeight: number } {
  let calls = 0;
  let lastHeight = 0;
  const callers = new Set<string>();
  for (const tx of txs) {
    lastHeight = Math.max(lastHeight, tx.block_height);
    if (!tx.success) continue;
    const hits = (tx.messages ?? []).filter((m) => (m.value as { pkg_path?: string })?.pkg_path === pkgPath);
    if (!hits.length) continue;
    calls += 1;
    for (const m of hits) {
      const c = (m.value as { caller?: string }).caller;
      if (c) callers.add(c);
    }
  }
  return { calls, callers: callers.size, lastHeight };
}

async function build(net: GnoNetwork): Promise<Showcase> {
  if (!net.indexerUrl) throw new Error(`${net.name} has no tx-indexer configured, so deployments cannot be listed.`);
  const all = packagesFrom(await deployTransactions(net));
  const pkgs = all.slice(0, MAX_PACKAGES);

  const entries: ShowcaseEntry[] = [];
  // A few packages at a time, to stay polite to the public indexer and RPC.
  for (let i = 0; i < pkgs.length; i += 6) {
    entries.push(
      ...(await Promise.all(
        pkgs.slice(i, i + 6).map(async (p): Promise<ShowcaseEntry> => {
          const [meta, txs] = await Promise.allSettled([vm.pkgMeta(net, p.pkgPath), realmTransactions(net, p.pkgPath, ACTIVITY_LIMIT)]);
          let status: string | undefined;
          if (meta.status === "fulfilled" && meta.value.ok) {
            try {
              status = (JSON.parse(meta.value.data) as { status?: string }).status;
            } catch {
              status = undefined;
            }
          }
          const activity = txs.status === "fulfilled" ? activityOf(p.pkgPath, txs.value) : { calls: 0, callers: 0, lastHeight: p.deployHeight };
          return {
            ...p,
            status,
            ...activity,
            lastHeight: Math.max(activity.lastHeight, p.deployHeight),
            callsCapped: txs.status === "fulfilled" && txs.value.length >= ACTIVITY_LIMIT,
            error: txs.status === "rejected" ? `Activity unavailable: ${(txs.reason as Error).message}` : undefined,
          };
        }),
      )),
    );
  }

  return {
    networkId: net.id,
    entries,
    totals: {
      packages: all.length,
      calls: entries.reduce((n, e) => n + e.calls, 0),
      developers: new Set(all.map((p) => p.creator).filter(Boolean)).size,
    },
    truncated: all.length > pkgs.length,
    generatedAt: Date.now(),
  };
}
