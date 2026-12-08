import { connection } from "next/server";
import { execStatus } from "@/lib/exec/adapter";
import { aiConfigured, aiModel } from "@/lib/ai/groq";
import { NETWORKS } from "@/lib/gno/networks";
import { json, localNetworkEnabled } from "@/lib/server/http";

/** Server capabilities. Reports configuration only, never secret values. */
export async function GET() {
  await connection();
  const exec = await execStatus();
  return json({
    exec,
    ai: { configured: aiConfigured(), model: aiConfigured() ? aiModel() : undefined },
    networks: Object.values(NETWORKS)
      .filter((n) => n.id !== "local" || localNetworkEnabled())
      .map(({ id, name, chainId, rpcUrl, webUrl, indexerUrl, faucetUrl, readOnly, description }) => ({
        id, name, chainId, rpcUrl, webUrl, indexerUrl, faucetUrl, readOnly, description,
      })),
  });
}
