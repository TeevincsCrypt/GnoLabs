import { packageFiles, readPackageName, setModulePath } from "../exec/package-files";
import type { GnoNetwork } from "../gno/networks";
import type { ProjectFile } from "../types";

/** Files sent in MsgAddPackage, with gnomod.toml's module set to the deploy path. */
export function deploymentFiles(files: ProjectFile[], pkgPath: string): ProjectFile[] {
  return packageFiles(files).map((f) => (f.path === "gnomod.toml" ? { ...f, content: setModulePath(f.content, pkgPath) } : f));
}

export function packageNameOf(files: ProjectFile[], pkgPath: string): string {
  return readPackageName(files) ?? pkgPath.split("/").pop() ?? "";
}

/**
 * Fee in ugnot for a gas-wanted value given the chain's minimum gas price
 * (auth/gasprice returns e.g. {gas: "1000", price: "1ugnot"}: 1ugnot per 1000 gas).
 * A 10% margin absorbs gas-price updates between query and inclusion.
 */
export function feeFor(gasWanted: number, gp: { gas: string; price: string } | null): { fee: number; basis: string } | null {
  const m = gp ? /^(\d+)ugnot$/.exec(gp.price) : null;
  const per = gp ? Number(gp.gas) : 0;
  // Unknown gas price: the developer must enter the fee; GnoLabs does not guess.
  if (!gp || !m || !per) return null;
  // Integer arithmetic: ceil(gasWanted × price ÷ per × 1.1) without float drift.
  const fee = Math.ceil((gasWanted * Number(m[1]) * 11) / (per * 10));
  return { fee, basis: `chain gas price ${gp.price} per ${gp.gas} gas + 10% margin` };
}

/**
 * Memo on every deployment GnoLabs prepares (Adena and gnokey). The Showcase
 * finds deployments by it, so it stays fixed when the product is renamed.
 */
export const DEPLOY_MEMO = "Deployed with GnoLabs";

export function gnokeyCommand(opts: { net: GnoNetwork; pkgPath: string; gasWanted: number; fee: number; keyName?: string; simulateOnly?: boolean }): string {
  const lines = [
    "gnokey maketx addpkg \\",
    "  -pkgdir . \\",
    `  -pkgpath ${opts.pkgPath} \\`,
    `  -gas-fee ${opts.fee}ugnot \\`,
    `  -gas-wanted ${opts.gasWanted} \\`,
    `  -memo "${DEPLOY_MEMO}" \\`,
    "  -broadcast \\",
    ...(opts.simulateOnly ? ["  -simulate only \\"] : []),
    `  -chainid ${opts.net.chainId} \\`,
    `  -remote ${opts.net.rpcUrl} \\`,
    `  ${opts.keyName || "<your-key-name>"}`,
  ];
  return lines.join("\n");
}

export const totalBytes = (files: ProjectFile[]) => files.reduce((n, f) => n + new TextEncoder().encode(f.content).length, 0);
