import { account } from "@/lib/gno/rpc";
import { addressTransactions } from "@/lib/gno/indexer";
import { isAddress } from "@/lib/gno/pkgpath";
import { fail, fromError, json, rateLimit, resolveNetwork } from "@/lib/server/http";

/** Account and recent transactions for an address (deployments history). */
export async function GET(req: Request) {
  const limited = rateLimit(req, "lens", 240);
  if (limited) return limited;
  const url = new URL(req.url);
  const net = resolveNetwork(url.searchParams.get("network"));
  if (net instanceof Response) return net;
  const addr = url.searchParams.get("address") ?? "";
  if (!isAddress(addr)) return fail("Invalid address.");
  try {
    const acct = await account(net, addr);
    let txs = null;
    let txError: string | undefined;
    if (net.indexerUrl) {
      try {
        txs = await addressTransactions(net, addr, 25);
      } catch (e) {
        txError = (e as Error).message;
      }
    } else txError = `${net.name} has no transaction indexer configured.`;
    return json({ data: { account: acct, txs, txError } });
  } catch (e) {
    return fromError(e);
  }
}
