"use client";
import { api } from "../client/api";

export interface PkgMeta {
  path: string;
  status: "absent" | "inert" | "live" | string;
  creator?: string;
  height?: number;
  reason?: string;
  pending?: unknown;
}

export interface Verification {
  checkedAt: number;
  meta?: PkgMeta;
  metaError?: string;
  files?: string[];
  missingFiles?: string[];
  renderOk?: boolean;
  renderError?: string;
}

/** Reads the deployed package back from the chain with GnoLens queries. */
export async function verifyDeployment(network: string, pkgPath: string, expectedFiles: string[]): Promise<Verification> {
  const v: Verification = { checkedAt: Date.now() };
  try {
    v.meta = await api.lens<PkgMeta>(network, "meta", { path: pkgPath });
  } catch (e) {
    v.metaError = (e as Error).message;
  }
  if (v.meta?.status === "live" || v.meta?.status === "inert") {
    try {
      v.files = await api.lens<string[]>(network, "files", { path: pkgPath });
      v.missingFiles = expectedFiles.filter((f) => !v.files!.includes(f));
    } catch (e) {
      v.missingFiles = undefined;
      v.metaError = v.metaError ?? (e as Error).message;
    }
    if (v.meta.status === "live") {
      try {
        await api.lens<string>(network, "render", { path: pkgPath });
        v.renderOk = true;
      } catch (e) {
        v.renderOk = false;
        v.renderError = (e as Error).message;
      }
    }
  }
  return v;
}

/** Polls until the package is live (Onyx enables inert packages after approval) or the timeout passes. */
export async function waitForLive(network: string, pkgPath: string, timeoutMs = 90_000, onTick?: (m?: PkgMeta) => void): Promise<PkgMeta | undefined> {
  const end = Date.now() + timeoutMs;
  let last: PkgMeta | undefined;
  while (Date.now() < end) {
    try {
      last = await api.lens<PkgMeta>(network, "meta", { path: pkgPath });
      onTick?.(last);
      if (last.status === "live") return last;
    } catch {
      // transient RPC errors: keep polling
    }
    await new Promise((r) => setTimeout(r, 4000));
  }
  return last;
}
