"use client";
import { ChevronDown, ExternalLink, LogOut, RefreshCw, Wallet } from "lucide-react";
import type * as React from "react";
import { useWorkspace } from "../providers/workspace";
import { useWallet, walletNetworkLabel } from "../providers/wallet";
import { Button } from "../ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "../ui/dropdown";
import { Dot } from "../status";
import { Tip } from "../ui/tooltip";
import { ADENA_INSTALL_URL } from "@/lib/wallet/adena";
import { formatNumber, formatUgnot, shortAddr, ugnotFromCoins } from "@/lib/utils";
import { CopyButton } from "../ui/misc";
import type { NetworkId } from "@/lib/gno/networks";

export function NetworkMenu() {
  const { network, setNetwork, availableNetworks, status, statusError, statusLoading, refreshStatus } = useWorkspace();
  const tone = statusError ? "err" : status && !status.chainIdMatches ? "warn" : status ? "ok" : "idle";
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="secondary" size="sm" className="gap-2">
          <Dot tone={tone} />
          <span>{network.name}</span>
          {status && <span className="hidden font-mono text-[11px] text-muted sm:inline">#{formatNumber(status.latestBlockHeight)}</span>}
          <ChevronDown className="text-muted" />
        </Button>
      </DropdownTrigger>
      <DropdownContent className="w-72">
        <DropdownLabel>Network</DropdownLabel>
        {availableNetworks.map((n) => (
          <DropdownItem key={n.id} onSelect={() => setNetwork(n.id as NetworkId)}>
            <span className={n.id === network.id ? "text-accent" : ""}>{n.name}</span>
            <span className="ml-auto font-mono text-[10px] text-subtle">{n.chainId}</span>
            {n.readOnly && <span className="text-[10px] text-subtle">read-only</span>}
          </DropdownItem>
        ))}
        <DropdownSeparator />
        <div className="space-y-1 px-2 py-1.5 text-[11px]">
          <div className="flex justify-between gap-2">
            <span className="text-muted">RPC</span>
            <span className="truncate font-mono text-subtle">{network.rpcUrl.replace(/^https?:\/\//, "")}</span>
          </div>
          {statusLoading && !status && !statusError && <div className="text-muted">Checking connectivity…</div>}
          {statusError && <div className="text-danger">Unreachable: {statusError}</div>}
          {status && (
            <>
              <div className="flex justify-between"><span className="text-muted">Chain ID</span><span className="font-mono">{status.chainId}</span></div>
              <div className="flex justify-between"><span className="text-muted">Block height</span><span className="font-mono">{formatNumber(status.latestBlockHeight)}</span></div>
              {status.buildVersion && <div className="flex justify-between"><span className="text-muted">Release</span><span className="font-mono">{status.buildVersion}</span></div>}
              {!status.chainIdMatches && <div className="text-warning">Chain ID differs from the expected {network.chainId}.</div>}
            </>
          )}
        </div>
        <DropdownItem onSelect={(e) => { e.preventDefault(); refreshStatus(); }}>
          <RefreshCw /> Refresh status
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}

export function WalletMenu() {
  const w = useWallet();
  const { network } = useWorkspace();
  if (w.installed === null) return <Button size="sm" variant="secondary" disabled><Wallet />Wallet</Button>;
  if (!w.installed) {
    return (
      <Tip content="Adena is the browser wallet for Gno.land. GnoStudio never asks for keys or seed phrases.">
        <Button size="sm" variant="secondary" asChild>
          <a href={ADENA_INSTALL_URL} target="_blank" rel="noreferrer"><Wallet />Install Adena<ExternalLink /></a>
        </Button>
      </Tip>
    );
  }
  if (!w.connected) {
    return (
      <Button size="sm" variant="primary" onClick={w.connect} disabled={w.busy} title={w.error}>
        <Wallet />{w.busy ? "Connecting…" : "Connect Adena"}
      </Button>
    );
  }
  const wrong = w.chainId !== network.chainId;
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button size="sm" variant="secondary" className="gap-2">
          <Dot tone={wrong ? "warn" : "ok"} />
          <span className="font-mono text-[12px]">{shortAddr(w.address!)}</span>
          <ChevronDown className="text-muted" />
        </Button>
      </DropdownTrigger>
      <DropdownContent className="w-80">
        <DropdownLabel>Adena account</DropdownLabel>
        <div className="space-y-1.5 px-2 py-1 text-[11px]">
          <div className="flex items-center gap-1">
            <span className="break-all font-mono text-fg">{w.address}</span>
            <CopyButton text={w.address!} />
          </div>
          <div className="flex justify-between"><span className="text-muted">Wallet network</span><span>{walletNetworkLabel(w.chainId)} <span className="font-mono text-subtle">({w.chainId})</span></span></div>
          <div className="flex justify-between"><span className="text-muted">Balance (from wallet)</span><span className="font-mono">{formatUgnot(ugnotFromCoins(w.coins))}</span></div>
          {wrong && (
            <div className="rounded border border-warning/30 bg-warning-muted p-2 text-warning">
              Adena is on {walletNetworkLabel(w.chainId)}, but GnoStudio is set to {network.name} ({network.chainId}).
            </div>
          )}
          {w.error && <div className="text-danger">{w.error}</div>}
        </div>
        {wrong && !network.readOnly && (
          <DropdownItem onSelect={() => w.switchTo({ chainId: network.chainId, name: network.name, rpcUrl: network.rpcUrl })}>
            <RefreshCw /> Switch Adena to {network.name}
          </DropdownItem>
        )}
        <DropdownItem onSelect={() => void w.refresh()}><RefreshCw /> Refresh account</DropdownItem>
        <DropdownSeparator />
        <DropdownItem onSelect={w.disconnect}><LogOut /> Disconnect</DropdownItem>
        <div className="px-2 pb-1 text-[10px] text-subtle">Disconnect makes GnoStudio forget this account. To revoke access entirely, remove the site in Adena’s settings.</div>
      </DropdownContent>
    </Dropdown>
  );
}

export function Topbar({ title }: { title?: React.ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-white/80 px-5 backdrop-blur">
      <div className="min-w-0 truncate text-[14px] font-semibold text-fg">{title}</div>
      <div className="flex items-center gap-2">
        <NetworkMenu />
        <WalletMenu />
      </div>
    </header>
  );
}
