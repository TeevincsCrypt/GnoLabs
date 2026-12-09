"use client";
import * as React from "react";
import * as adena from "@/lib/wallet/adena";
import { BRAND } from "@/lib/brand";
import { networkByChainId } from "@/lib/gno/networks";

export interface WalletState {
  installed: boolean | null; // null = still detecting
  connected: boolean;
  address?: string;
  coins?: string;
  chainId?: string;
  networkName?: string;
  rpcUrl?: string;
  error?: string;
  busy: boolean;
}

interface WalletCtx extends WalletState {
  connect: () => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
  switchTo: (n: { chainId: string; name: string; rpcUrl: string }) => Promise<void>;
}

const Ctx = React.createContext<WalletCtx | null>(null);
const SESSION_KEY = "gnolabs:wallet-connected";
/** Set while the product was called GnoStudio; still honoured on read. */
const LEGACY_SESSION_KEY = "gnostudio:wallet-connected";
const wasConnected = () => Boolean(localStorage.getItem(SESSION_KEY) ?? localStorage.getItem(LEGACY_SESSION_KEY));

export function useWallet(): WalletCtx {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useWallet outside WalletProvider");
  return c;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<WalletState>({ installed: null, connected: false, busy: false });

  const refresh = React.useCallback(async () => {
    try {
      const [acct, net] = await Promise.all([adena.getAccount(), adena.getNetwork()]);
      if (!acct) {
        setState((s) => ({ ...s, connected: false, address: undefined, coins: undefined, error: undefined }));
        return;
      }
      setState((s) => ({
        ...s,
        connected: true,
        address: acct.address,
        coins: acct.coins,
        chainId: net?.chainId ?? acct.chainId,
        networkName: net?.networkName,
        rpcUrl: net?.rpcUrl,
        error: undefined,
      }));
    } catch (e) {
      setState((s) => ({ ...s, connected: false, error: (e as Error).message }));
    }
  }, []);

  React.useEffect(() => {
    let alive = true;
    adena.waitForAdena().then(async (a) => {
      if (!alive) return;
      setState((s) => ({ ...s, installed: Boolean(a) }));
      if (a) {
        adena.onWalletChange(() => {
          if (wasConnected()) void refresh();
        });
        // Only re-read the account if the user connected in a previous visit.
        if (wasConnected()) await refresh();
      }
    });
    return () => {
      alive = false;
    };
  }, [refresh]);

  const connect = React.useCallback(async () => {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try {
      await adena.connect(BRAND.product);
      localStorage.setItem(SESSION_KEY, "1");
      await refresh();
    } catch (e) {
      setState((s) => ({ ...s, error: (e as Error).message }));
    } finally {
      setState((s) => ({ ...s, busy: false }));
    }
  }, [refresh]);

  /**
   * Adena's injected API has no disconnect method: GnoLabs forgets the
   * account locally. Revoke the site in Adena's settings to remove access.
   */
  const disconnect = React.useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LEGACY_SESSION_KEY);
    setState((s) => ({ installed: s.installed, connected: false, busy: false }));
  }, []);

  const switchTo = React.useCallback(
    async (n: { chainId: string; name: string; rpcUrl: string }) => {
      setState((s) => ({ ...s, busy: true, error: undefined }));
      try {
        await adena.switchNetwork(n);
        await refresh();
      } catch (e) {
        setState((s) => ({ ...s, error: (e as Error).message }));
      } finally {
        setState((s) => ({ ...s, busy: false }));
      }
    },
    [refresh],
  );

  return <Ctx.Provider value={{ ...state, connect, disconnect, refresh, switchTo }}>{children}</Ctx.Provider>;
}

export function walletNetworkLabel(chainId?: string): string {
  if (!chainId) return "unknown network";
  return networkByChainId(chainId)?.name ?? chainId;
}
