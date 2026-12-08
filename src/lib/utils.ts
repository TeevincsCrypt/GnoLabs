import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortAddr(a: string, n = 6): string {
  return a.length > 2 * n + 3 ? `${a.slice(0, n + 2)}…${a.slice(-n)}` : a;
}

export function shortHash(h: string, n = 8): string {
  return h.length > 2 * n + 1 ? `${h.slice(0, n)}…${h.slice(-n)}` : h;
}

export function timeAgo(ts: number | string | undefined): string {
  if (ts === undefined) return "";
  const t = typeof ts === "string" ? Date.parse(ts) : ts;
  if (!Number.isFinite(t)) return "";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function formatUgnot(amount: string | number | undefined): string {
  if (amount === undefined || amount === "") return "—";
  const n = typeof amount === "number" ? amount : Number(String(amount).replace(/ugnot$/, ""));
  if (!Number.isFinite(n)) return String(amount);
  return `${(n / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 6 })} GNOT`;
}

/** Parses a tm2 coins string such as "1000ugnot,5foo" and returns the ugnot amount. */
export function ugnotFromCoins(coins: string | undefined): number | undefined {
  if (!coins) return coins === "" ? 0 : undefined;
  const m = /(\d+)ugnot/.exec(coins);
  return m ? Number(m[1]) : 0;
}

export function formatNumber(n: number | string | undefined): string {
  if (n === undefined || n === "") return "—";
  const v = Number(n);
  return Number.isFinite(v) ? v.toLocaleString() : String(n);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
