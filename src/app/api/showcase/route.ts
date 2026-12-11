import { connection } from "next/server";
import { showcase } from "@/lib/gno/showcase";
import { fromError, json, rateLimit, resolveNetwork } from "@/lib/server/http";

/** Packages deployed through GnoLabs on a network, read from its tx-indexer and RPC. */
export async function GET(req: Request) {
  await connection();
  const limited = rateLimit(req, "showcase", 30);
  if (limited) return limited;
  const url = new URL(req.url);
  const net = resolveNetwork(url.searchParams.get("network"));
  if (net instanceof Response) return net;
  try {
    return json({ data: await showcase(net, { fresh: url.searchParams.get("fresh") === "1" }) });
  } catch (e) {
    return fromError(e);
  }
}
