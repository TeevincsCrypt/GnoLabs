"use client";
import * as React from "react";
import { api, type Health } from "@/lib/client/api";
import { NETWORKS, type GnoNetwork, type NetworkId } from "@/lib/gno/networks";
import { getSettings, updateSettings, useSettings } from "@/lib/store/settings";

export interface NetworkStatus {
  chainId: string;
  latestBlockHeight: string;
  latestBlockTime: string;
  version: string;
  buildVersion?: string;
  catchingUp: boolean;
  chainIdMatches: boolean;
  rpcUrl: string;
}

interface WorkspaceCtx {
  health: Health | null;
  healthError: string | null;
  refreshHealth: () => void;
  network: GnoNetwork;
  setNetwork: (id: NetworkId) => void;
  availableNetworks: GnoNetwork[];
  status: NetworkStatus | null;
  statusError: string | null;
  statusLoading: boolean;
  refreshStatus: () => void;
}

const Ctx = React.createContext<WorkspaceCtx | null>(null);

export function useWorkspace(): WorkspaceCtx {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useWorkspace outside WorkspaceProvider");
  return c;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const settings = useSettings();
  const [health, setHealth] = React.useState<Health | null>(null);
  const [healthError, setHealthError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<NetworkStatus | null>(null);
  const [statusError, setStatusError] = React.useState<string | null>(null);
  const [statusLoading, setStatusLoading] = React.useState(true);

  const refreshHealth = React.useCallback(() => {
    api.health().then(
      (h) => {
        setHealth(h);
        setHealthError(null);
      },
      (e: Error) => setHealthError(e.message),
    );
  }, []);
  React.useEffect(refreshHealth, [refreshHealth]);

  const availableNetworks = React.useMemo(() => {
    if (!health) return [NETWORKS.onyx, NETWORKS.mainnet];
    return health.networks.map((n) => NETWORKS[n.id as NetworkId]).filter(Boolean);
  }, [health]);

  const network = NETWORKS[settings.network] ?? NETWORKS.onyx;

  const refreshStatus = React.useCallback(() => {
    setStatusLoading(true);
    api.lens<NetworkStatus>(network.id, "status").then(
      (s) => {
        setStatus(s);
        setStatusError(null);
        setStatusLoading(false);
      },
      (e: Error) => {
        setStatus(null);
        setStatusError(e.message);
        setStatusLoading(false);
      },
    );
  }, [network.id]);

  React.useEffect(() => {
    // During hydration the settings snapshot is the server default; wait for
    // the stored network so we do not query the wrong RPC first.
    if (network.id !== getSettings().network) return;
    setStatus(null);
    refreshStatus();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refreshStatus();
    }, 20_000);
    return () => clearInterval(t);
  }, [refreshStatus, network.id]);

  const value: WorkspaceCtx = {
    health, healthError, refreshHealth,
    network,
    setNetwork: (id) => updateSettings({ network: id }),
    availableNetworks,
    status, statusError, statusLoading, refreshStatus,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
