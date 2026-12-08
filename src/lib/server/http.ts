import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NETWORKS, type GnoNetwork, type NetworkId } from "../gno/networks";
import { RpcError } from "../gno/rpc";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: message, ...extra }, status);
}

/** Maps library errors to HTTP responses without leaking stack traces. */
export function fromError(e: unknown): Response {
  if (e instanceof RpcError) {
    const status = e.kind === "not_found" ? 404 : e.kind === "timeout" ? 504 : 502;
    return fail(e.message, status, { kind: e.kind });
  }
  const msg = e instanceof Error ? e.message : String(e);
  return fail(msg, 500);
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}

/**
 * Fixed-window, in-memory rate limit per client IP and bucket. Good enough for a
 * single instance; a multi-instance deployment should front this with a shared
 * limiter (see docs/architecture.md).
 */
const windows = new Map<string, { start: number; count: number }>();
export function rateLimit(req: Request, bucket: string, perMinute: number): Response | null {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start > 60_000) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) for (const [k, v] of windows) if (now - v.start > 60_000) windows.delete(k);
    return null;
  }
  w.count++;
  if (w.count > perMinute) {
    return fail(`Rate limit exceeded (${perMinute}/min for ${bucket}). Try again shortly.`, 429);
  }
  return null;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** When GNOSTUDIO_EXEC_TOKEN is set, toolchain execution requires it. */
export function checkExecToken(req: Request): Response | null {
  const expected = process.env.GNOSTUDIO_EXEC_TOKEN;
  if (!expected) return null;
  const got = req.headers.get("x-gnostudio-exec-token") ?? "";
  if (!safeEqual(got, expected)) return fail("A valid execution token is required (set it in Settings).", 401);
  return null;
}

/** The local gnodev network is only reachable when the server runs next to it. */
export function localNetworkEnabled(): boolean {
  const v = process.env.GNOSTUDIO_ENABLE_LOCAL_NETWORK;
  if (v) return v === "1" || v === "true";
  return process.env.NODE_ENV === "development";
}

export function resolveNetwork(id: string | null | undefined): GnoNetwork | Response {
  const nid = (id || "onyx") as NetworkId;
  const net = NETWORKS[nid];
  if (!net) return fail(`Unknown network "${id}".`, 400);
  if (nid === "local" && !localNetworkEnabled()) {
    return fail("The local network is disabled on this server (set GNOSTUDIO_ENABLE_LOCAL_NETWORK=1).", 403);
  }
  return net;
}

export async function readJson<T>(req: Request, maxBytes = 2_000_000): Promise<T | Response> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) return fail("Request body too large.", 413);
  const text = await req.text();
  if (text.length > maxBytes) return fail("Request body too large.", 413);
  try {
    return JSON.parse(text) as T;
  } catch {
    return fail("Invalid JSON body.");
  }
}
