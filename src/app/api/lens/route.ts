import { getStatus, vm, gasPrice, account, abciQuery } from "@/lib/gno/rpc";
import { checkLensPath, pkgDoc, realmState } from "@/lib/gno/lens";
import { realmTransactions, recentDeploys } from "@/lib/gno/indexer";
import { isAddress } from "@/lib/gno/pkgpath";
import { fail, fromError, json, rateLimit, resolveNetwork } from "@/lib/server/http";
import type { AbciResult } from "@/lib/gno/rpc";

/**
 * GnoLens: read-only chain queries. Every value returned comes from the
 * network's RPC or indexer; nothing is cached or synthesized.
 *
 *   GET /api/lens?network=onyx&op=<op>&path=<pkgPath>[&...]
 */
export async function GET(req: Request) {
  const limited = rateLimit(req, "lens", Number(process.env.GNOLABS_LENS_RATE_PER_MIN || 240));
  if (limited) return limited;
  const url = new URL(req.url);
  const net = resolveNetwork(url.searchParams.get("network"));
  if (net instanceof Response) return net;
  const op = url.searchParams.get("op") ?? "";
  const needPath = () => checkLensPath(url.searchParams.get("path"));
  const abci = (r: AbciResult, map: (d: string) => unknown = (d) => d) =>
    r.ok ? json({ data: map(r.data) }) : fail(r.errorMessage || "query failed", 404, { errorType: r.errorType });

  try {
    switch (op) {
      case "status": {
        const s = await getStatus(net);
        const { network: chainId, ...rest } = s;
        return json({ data: { ...rest, chainId, networkId: net.id, rpcUrl: net.rpcUrl, expectedChainId: net.chainId, chainIdMatches: chainId === net.chainId } });
      }
      case "gasprice":
        return json({ data: await gasPrice(net) });
      case "account": {
        const addr = url.searchParams.get("address") ?? "";
        if (!isAddress(addr)) return fail("Invalid address.");
        return json({ data: await account(net, addr) });
      }
      case "vmparams": {
        // Read-only chain parameters that explain parked (inert) packages:
        // what storage costs, the default deposit ceiling, and who approves.
        const keys = ["code_submission_policy", "pkg_approvers", "storage_price", "default_deposit"] as const;
        const out: Record<string, string | null> = {};
        for (const k of keys) {
          const r = await abciQuery(net, `params/vm:p:${k}`);
          out[k] = r.ok ? r.data : null;
        }
        return json({ data: out });
      }
      case "recentdeploys": {
        // The latest package submissions and whether each is live or still
        // parked: shows whether the network's approver is keeping up.
        const deploys = await recentDeploys(net, 25);
        const withStatus = await Promise.all(
          deploys.map(async (d) => {
            const r = await vm.pkgMeta(net, d.path);
            let status = "unknown";
            if (r.ok) {
              try {
                status = (JSON.parse(r.data) as { status?: string }).status ?? "unknown";
              } catch {}
            }
            return { ...d, status };
          }),
        );
        return json({ data: withStatus });
      }
      case "inertpaths": {
        const prefix = url.searchParams.get("prefix") ?? "gno.land/r/";
        if (!/^gno\.land\/[rp]\/[\w./-]*$/.test(prefix)) return fail("Prefix must start with gno.land/r/ or gno.land/p/.");
        return abci(await abciQuery(net, "vm/qinertpaths?limit=100", prefix), (d) => d.split("\n").filter(Boolean));
      }
      case "paths": {
        const prefix = url.searchParams.get("prefix") ?? "";
        if (!/^(gno\.land\/[rpe]\/[\w./-]*|@[\w-]+)$/.test(prefix)) return fail("Prefix must start with gno.land/r/, gno.land/p/ or gno.land/e/.");
        return abci(await vm.paths(net, prefix, 50), (d) => d.split("\n").filter(Boolean));
      }
    }

    const path = needPath();
    if (!path) return fail("Missing or invalid package path (expected gno.land/r/... or gno.land/p/...).");

    switch (op) {
      case "render": {
        const sub = (url.searchParams.get("sub") ?? "").slice(0, 256);
        return abci(await vm.render(net, path, sub));
      }
      case "files":
        return abci(await vm.file(net, path), (d) => d.split("\n").filter(Boolean));
      case "file": {
        const name = url.searchParams.get("file") ?? "";
        if (!/^[\w.-]+(\/[\w.-]+)*$/.test(name) || name.includes("..")) return fail("Invalid file name.");
        return abci(await vm.file(net, `${path}/${name}`));
      }
      case "doc": {
        const d = await pkgDoc(net, path);
        return "ok" in d ? abci(d) : json({ data: d });
      }
      case "funcs":
        return abci(await vm.funcs(net, path), (d) => JSON.parse(d));
      case "state": {
        const s = await realmState(net, path);
        return "ok" in s ? abci(s) : json({ data: s });
      }
      case "eval": {
        const expr = (url.searchParams.get("expr") ?? "").trim();
        if (!expr || expr.length > 512) return fail("Expression required (max 512 characters).");
        return abci(await vm.eval(net, path, expr));
      }
      case "meta":
        return abci(await vm.pkgMeta(net, path), (d) => JSON.parse(d));
      case "storage": {
        const r = await vm.storage(net, path);
        return abci(r, (d) => {
          const m = /storage:\s*(\d+),\s*deposit:\s*(\d+)/.exec(d);
          return m ? { storageBytes: Number(m[1]), depositUgnot: m[2], raw: d } : { raw: d };
        });
      }
      case "txs": {
        if (!net.indexerUrl) return fail(`${net.name} has no transaction indexer configured.`, 404);
        return json({ data: await realmTransactions(net, path, 25) });
      }
      default:
        return fail(`Unknown op "${op}".`);
    }
  } catch (e) {
    return fromError(e);
  }
}
