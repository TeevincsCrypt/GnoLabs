import "server-only";
import type { ExecAction, ExecResult, ProjectFile } from "../types";
import { localToolchainFromEnv, runLocal, toolchainVersion } from "./local";

/**
 * Execution adapter. GnoLabs never simulates toolchain results: it either
 * runs the real gno binary (local), forwards the request to a GnoLabs worker
 * that does (remote), or reports that no toolchain is available (disabled).
 *
 *   GNOLABS_EXEC_MODE=local|remote|disabled|auto (default auto)
 *   auto = local if the gno binary runs, else remote if GNOLABS_WORKER_URL
 *          is set, else disabled.
 */
export type ExecMode = "local" | "remote" | "disabled";

export interface ExecStatusInfo {
  mode: ExecMode;
  available: boolean;
  version?: string;
  detail: string;
  gnoRoot?: string;
  workerUrl?: string;
  requiresToken: boolean;
}

let cached: { at: number; info: ExecStatusInfo } | null = null;

export async function execStatus(force = false): Promise<ExecStatusInfo> {
  if (!force && cached && Date.now() - cached.at < 30_000) return cached.info;
  const info = await computeStatus();
  cached = { at: Date.now(), info };
  return info;
}

/**
 * Reads GNOLABS_WORKER_URL. Surrounding spaces or quotes are dropped, and an
 * address without a scheme ("worker.example.com") gets https://.
 */
export function parseWorkerUrl(raw: string | undefined): { url?: URL; error?: string } {
  const v = (raw ?? "").trim().replace(/^["']|["']$/g, "").trim();
  if (!v) return {};
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "GNOLABS_WORKER_URL must be an http(s) address." };
    return { url };
  } catch {
    return { error: "GNOLABS_WORKER_URL is not a valid address. Use the worker's full address, e.g. https://worker.example.com." };
  }
}

async function computeStatus(): Promise<ExecStatusInfo> {
  const configured = (process.env.GNOLABS_EXEC_MODE || "auto").toLowerCase();
  const requiresToken = Boolean(process.env.GNOLABS_EXEC_TOKEN);
  const worker = parseWorkerUrl(process.env.GNOLABS_WORKER_URL);

  if (configured === "disabled") {
    return { mode: "disabled", available: false, requiresToken, detail: "Execution is disabled (GNOLABS_EXEC_MODE=disabled)." };
  }
  if (configured === "local" || configured === "auto") {
    const tc = localToolchainFromEnv();
    const v = await toolchainVersion(tc);
    if (v.available) {
      return {
        mode: "local", available: true, version: v.version, gnoRoot: tc.gnoRoot, requiresToken,
        detail: `Local gno toolchain (${tc.gnoBin}).`,
      };
    }
    if (configured === "local") {
      return { mode: "local", available: false, requiresToken, detail: v.error ?? "gno toolchain unavailable" };
    }
  }
  if ((configured === "remote" || configured === "auto") && worker.error) {
    return { mode: "remote", available: false, requiresToken, detail: worker.error };
  }
  if ((configured === "remote" || configured === "auto") && worker.url) {
    const workerUrl = worker.url.origin;
    try {
      const res = await fetch(new URL("/api/forge/status", worker.url), {
        headers: workerHeaders(),
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      const body = (await res.json()) as { exec?: ExecStatusInfo };
      const remote = body.exec;
      if (res.ok && remote?.available && remote.mode === "local") {
        return {
          mode: "remote", available: true, version: remote.version, workerUrl, requiresToken,
          detail: `Remote GnoLabs worker at ${worker.url.host}.`,
        };
      }
      return { mode: "remote", available: false, workerUrl, requiresToken, detail: `Worker responded without a usable toolchain (HTTP ${res.status}).` };
    } catch (e) {
      return { mode: "remote", available: false, workerUrl, requiresToken, detail: `Worker unreachable: ${(e as Error).message}` };
    }
  }
  return {
    mode: "disabled", available: false, requiresToken,
    detail: "No gno toolchain found and no worker configured. See docs/installation.md.",
  };
}

function workerHeaders(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (process.env.GNOLABS_WORKER_TOKEN) h["x-gnolabs-exec-token"] = process.env.GNOLABS_WORKER_TOKEN;
  return h;
}

export async function execute(action: ExecAction, files: ProjectFile[]): Promise<ExecResult> {
  const status = await execStatus();
  if (!status.available) {
    return {
      action, status: "toolchain_unavailable", exitCode: null, durationMs: 0, command: `gno ${action}`,
      stdout: "", stderr: "", diagnostics: [], toolchain: { mode: status.mode }, message: status.detail,
    };
  }
  if (status.mode === "local") {
    const r = await runLocal(action, files);
    return { ...r, toolchain: { mode: "local", version: status.version } };
  }
  // remote
  const res = await fetch(new URL("/api/forge/exec", parseWorkerUrl(process.env.GNOLABS_WORKER_URL).url!), {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify({ action, files }),
    signal: AbortSignal.timeout(120_000),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      action, status: "error", exitCode: null, durationMs: 0, command: `gno ${action}`, stdout: "", stderr: text.slice(0, 4000),
      diagnostics: [], toolchain: { mode: "remote" }, message: `Worker returned HTTP ${res.status}.`,
    };
  }
  // The worker answers like this server's own /api/forge/exec: { result: ExecResult }.
  const body = (await res.json()) as { result?: ExecResult };
  const r = body.result;
  if (!r || typeof r.status !== "string") {
    return {
      action, status: "error", exitCode: null, durationMs: 0, command: `gno ${action}`, stdout: "", stderr: JSON.stringify(body).slice(0, 4000),
      diagnostics: [], toolchain: { mode: "remote" }, message: "The worker's response was not a GnoLabs execution result.",
    };
  }
  return { ...r, toolchain: { mode: "remote", version: r.toolchain?.version ?? status.version } };
}
