"use client";
import { useSyncExternalStore } from "react";
import type { NetworkId } from "../gno/networks";

export interface Settings {
  network: NetworkId;
  /** sent as x-gnostudio-exec-token when the server requires it */
  execToken: string;
  editorFontSize: number;
  editorTheme: "gnostudio-light" | "gnostudio-dark" | "vs-dark" | "hc-black";
  wordWrap: boolean;
  /** default gas-wanted for deployments */
  deployGasWanted: number;
  aiEnabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  network: "onyx",
  execToken: "",
  editorFontSize: 13,
  editorTheme: "gnostudio-light",
  wordWrap: false,
  deployGasWanted: 50_000_000,
  aiEnabled: true,
};

const KEY = "gnostudio:settings";
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function read(): Settings {
  if (cache) return cache;
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    cache = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    cache = DEFAULT_SETTINGS;
  }
  return cache!;
}

export function getSettings(): Settings {
  return read();
}

export function updateSettings(patch: Partial<Settings>) {
  cache = { ...read(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  });
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => DEFAULT_SETTINGS,
  );
}
