"use client";
import { getSettings } from "../store/settings";
import type { ExecAction, ExecResult, ProjectFile } from "../types";
import type { AiResponse, AiRequest } from "../ai/types";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly body?: Record<string, unknown>) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch (e) {
    throw new ApiError(`Network error: ${(e as Error).message}`, 0);
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new ApiError(String(body?.error ?? `HTTP ${res.status}`), res.status, body ?? undefined);
  return body as T;
}

export interface Health {
  exec: { mode: string; available: boolean; version?: string; detail: string; requiresToken: boolean; workerUrl?: string };
  ai: { configured: boolean; model?: string };
  networks: {
    id: string; name: string; chainId: string; rpcUrl: string; webUrl?: string; indexerUrl?: string; faucetUrl?: string; readOnly: boolean; description: string;
  }[];
}

export const api = {
  health: () => request<Health>("/api/health"),

  exec: async (action: ExecAction, files: ProjectFile[]): Promise<ExecResult> => {
    const token = getSettings().execToken;
    const r = await request<{ result: ExecResult }>("/api/forge/exec", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { "x-gnolabs-exec-token": token } : {}) },
      body: JSON.stringify({ action, files }),
    });
    return r.result;
  },

  showcase: async (network: string, fresh = false): Promise<import("@/lib/gno/showcase").Showcase> => {
    const r = await request<{ data: import("@/lib/gno/showcase").Showcase }>(`/api/showcase?network=${encodeURIComponent(network)}${fresh ? "&fresh=1" : ""}`);
    return r.data;
  },

  lens: async <T>(network: string, op: string, params: Record<string, string> = {}): Promise<T> => {
    const q = new URLSearchParams({ network, op, ...params });
    const r = await request<{ data: T }>(`/api/lens?${q}`);
    return r.data;
  },

  address: async <T>(network: string, address: string): Promise<T> => {
    const r = await request<{ data: T }>(`/api/lens/address?${new URLSearchParams({ network, address })}`);
    return r.data;
  },

  tx: async <T>(network: string, hash: string): Promise<T> => {
    const r = await request<{ data: T }>(`/api/debugger/tx?${new URLSearchParams({ network, hash })}`);
    return r.data;
  },

  ai: async (req: AiRequest): Promise<AiResponse> => {
    const r = await request<{ result: AiResponse }>("/api/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
    return r.result;
  },

  aiModels: () => request<{ configured: boolean; model?: string; models: string[]; error?: string }>("/api/ai/models"),
};
