import { getBlockTime, getTx, hashToHex, normalizeTxHash, vm, RpcError } from "@/lib/gno/rpc";
import { decodeTx, parseExecution } from "@/lib/gno/tx";
import { fail, fromError, json, rateLimit, resolveNetwork } from "@/lib/server/http";

/**
 * Transaction lookup. Returns only data read from the node: the decoded tx,
 * its execution result, block time, and, when the failure has a Gno stack
 * frame, the source lines around it (fetched with vm/qfile).
 */
export async function GET(req: Request) {
  const limited = rateLimit(req, "debugger", 120);
  if (limited) return limited;
  const url = new URL(req.url);
  const net = resolveNetwork(url.searchParams.get("network"));
  if (net instanceof Response) return net;
  const raw = url.searchParams.get("hash") ?? "";
  const hash = normalizeTxHash(raw);
  if (!hash) return fail("Not a transaction hash. Paste the 64-character hex hash or the base64 hash returned by gnokey/Adena.");

  try {
    let tx;
    try {
      tx = await getTx(net, hash);
    } catch (e) {
      if (e instanceof RpcError && /could not find tx|not found/i.test(e.message)) {
        return fail(
          `No transaction with this hash on ${net.name} (${net.chainId}). Check the network, or wait a few seconds if it was just broadcast.`,
          404,
          { kind: "not_found" },
        );
      }
      throw e;
    }
    const execution = parseExecution(tx.tx_result);
    const decoded = decodeTx(tx.tx);
    const timestamp = await getBlockTime(net, tx.height);

    let source: { pkgPath: string; file: string; line: number; startLine: number; lines: string[] } | undefined;
    const frame = execution.frames.find((f) => f.pkgPath.startsWith("gno.land/"));
    if (frame) {
      const r = await vm.file(net, `${frame.pkgPath}/${frame.file}`).catch(() => null);
      if (r?.ok) {
        const all = r.data.split("\n");
        const startLine = Math.max(1, frame.line - 6);
        source = { pkgPath: frame.pkgPath, file: frame.file, line: frame.line, startLine, lines: all.slice(startLine - 1, frame.line + 5) };
      }
    }

    return json({
      data: {
        network: { id: net.id, name: net.name, chainId: net.chainId, webUrl: net.webUrl },
        hash: { base64: tx.hash || hash, hex: hashToHex(tx.hash || hash) },
        height: tx.height,
        index: tx.index,
        timestamp,
        execution,
        decoded,
        source,
      },
    });
  } catch (e) {
    return fromError(e);
  }
}
