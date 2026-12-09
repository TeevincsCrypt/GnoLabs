"use client";
import { useSyncExternalStore } from "react";
import type { NetworkId } from "../gno/networks";

export interface Settings {
  network: NetworkId;
  /** sent as x-gnolabs-exec-token when the server requires it */
  execToken: string;
  editorFontSize: number;
  editorTheme: "gnolabs-light" | "gnolabs-dark" | "vs-dark" | "hc-black";
  wordWrap: boolean;
  /** default gas-wanted for deployments */
  deployGasWanted: number;
  aiEnabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  network: "onyx",
  execToken: "",
  editorFontSize: 13,
  editorTheme: "gnolabs-light",
  wordWrap: false,
  deployGasWanted: 50_000_000,
  aiEnabled: true,
};

const KEY = "gnolabs:settings";
/** Settings saved while the product was called GnoStudio. */
const LEGACY_KEY = "gnostudio:settings";
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function read(): Settings {
  if (cache) return cache;
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) ?? "{}") as Partial<Settings> & { editorTheme?: string };
    if (typeof saved.editorTheme === "string" && saved.editorTheme.startsWith("gnostudio-")) {
      saved.editorTheme = saved.editorTheme.replace("gnostudio-", "gnolabs-") as Settings["editorTheme"];
    }
    cache = { ...DEFAULT_SETTINGS, ...(saved as Partial<Settings>) };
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
