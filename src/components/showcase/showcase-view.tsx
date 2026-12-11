"use client";
import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { api } from "@/lib/client/api";
import type { Showcase } from "@/lib/gno/showcase";
import { BRAND } from "@/lib/brand";
import { isNetworkId } from "@/lib/gno/networks";
import { DEPLOY_MEMO } from "@/lib/forge/deploy";
import { formatNumber } from "@/lib/utils";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Card, CardHeader } from "../ui/card";
import { Badge } from "../ui/badge";
import { EmptyState, ErrorState } from "../ui/states";
import { LoadingBlock, Spinner } from "../ui/spinner";
import { PageHeader } from "../ui/misc";

type Load = { state: "loading" } | { state: "ok"; data: Showcase } | { state: "error"; error: string };

const short = (a: string) => (a.length > 16 ? `${a.slice(0, 8)}…${a.slice(-6)}` : a);

export function ShowcaseView() {
  const { network, setNetwork } = useWorkspace();
  // ?network=onyx makes a shareable link open on that network.
  const urlNet = useSearchParams().get("network");
  React.useEffect(() => {
    if (urlNet && isNetworkId(urlNet) && urlNet !== network.id) setNetwork(urlNet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlNet]);
  const [load, setLoad] = React.useState<Load>({ state: "loading" });
  const [busy, setBusy] = React.useState(false);

  const fetchIt = React.useCallback(async (fresh = false) => {
    setBusy(true);
    try {
      setLoad({ state: "ok", data: await api.showcase(network.id, fresh) });
    } catch (e) {
      setLoad({ state: "error", error: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }, [network.id]);

  React.useEffect(() => {
    setLoad({ state: "loading" });
    void fetchIt();
  }, [fetchIt]);

  const web = (path: string) => (network.webUrl ? `${network.webUrl}/${path.replace(/^gno\.land\//, "")}` : undefined);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-5">
      <PageHeader
        icon={<Sparkles />}
        title="Showcase"
        description={<>Every package deployed through {BRAND.product} on {network.name}, found on chain and checked live. Nothing on this page is entered by hand.</>}
        actions={<Button variant="secondary" onClick={() => fetchIt(true)} disabled={busy}>{busy ? <Spinner /> : <RefreshCw />}Refresh</Button>}
      />

      {load.state === "loading" && <Card><LoadingBlock label={`Reading deployments from ${network.name}'s indexer…`} /></Card>}
      {load.state === "error" && <ErrorState title="Could not read deployments" message={load.error} />}
      {load.state === "ok" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Packages deployed" value={load.data.totals.packages} />
            <Stat label="Calls to them" value={load.data.totals.calls} hint={load.data.entries.some((e) => e.callsCapped) ? "at least" : undefined} />
            <Stat label="Developers" value={load.data.totals.developers} />
          </div>

          <Card>
            <CardHeader title="Deployments" description={`Newest first. Calls are successful transactions to each package, from any client.`} />
            {load.data.entries.length === 0 ? (
              <EmptyState
                icon={<Sparkles />}
                title={`No packages deployed through ${BRAND.product} on ${network.name} yet`}
                description="Deploy from GnoForge and the package appears here within a minute."
                action={<Button asChild variant="primary"><Link href="/forge">Open GnoForge</Link></Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12.5px]" data-testid="showcase-table">
                  <thead className="border-b border-border text-[11px] uppercase tracking-wide text-subtle">
                    <tr>
                      <th className="min-w-[18rem] px-4 py-2 font-medium">Package</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Creator</th>
                      <th className="px-4 py-2 font-medium">Deployed</th>
                      <th className="px-4 py-2 text-right font-medium">Calls</th>
                      <th className="px-4 py-2 text-right font-medium">Callers</th>
                      <th className="px-4 py-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {load.data.entries.map((e) => (
                      <tr key={e.pkgPath} className="align-top">
                        <td className="px-4 py-2.5">
                          <Link className="font-mono break-all text-fg hover:underline" href={`/lens?network=${network.id}&path=${encodeURIComponent(e.pkgPath)}`}>{e.pkgPath}</Link>
                          {e.error && <div className="mt-0.5 text-[11px] text-warning">{e.error}</div>}
                        </td>
                        <td className="px-4 py-2.5"><Badge tone={e.status === "live" ? "success" : e.status === "inert" ? "warning" : "neutral"}>{e.status ?? "unknown"}</Badge></td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-muted" title={e.creator}>{short(e.creator)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <Link className="font-mono text-muted hover:text-fg hover:underline" href={`/debugger?network=${network.id}&hash=${encodeURIComponent(e.deployTx)}`} title={e.deployTx}>
                            #{formatNumber(e.deployHeight)}
                            <span className="block text-[11px] text-subtle">{e.deployTx.slice(0, 10)}…</span>
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">{formatNumber(e.calls)}{e.callsCapped ? "+" : ""}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{formatNumber(e.callers)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">
                          <div className="flex justify-end gap-0.5">
                            <Button asChild size="sm" variant="ghost"><Link href={`/lens?network=${network.id}&path=${encodeURIComponent(e.pkgPath)}&tab=txs`}>Transactions</Link></Button>
                            {web(e.pkgPath) && <Button asChild size="sm" variant="ghost"><a href={web(e.pkgPath)} target="_blank" rel="noreferrer">gnoweb<ExternalLink /></a></Button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {load.data.truncated && <p className="border-t border-border px-4 py-2 text-[11px] text-subtle">Showing the newest {load.data.entries.length} of {load.data.totals.packages} packages.</p>}
          </Card>

          <p className="text-[11px] leading-relaxed text-subtle">
            How this is found: {BRAND.product} adds the memo <span className="font-mono">{DEPLOY_MEMO}</span> to each deployment it prepares (the Adena dialog and the gnokey command). This page asks {network.name}&apos;s tx-indexer for successful transactions with that memo, then reads each package&apos;s status from the chain (<span className="font-mono">vm/qpkgmeta_json</span>) and its transactions from the indexer. Anyone can verify each row by opening the transaction in the Debugger or any explorer. Page loads reuse a reading up to a minute old; Refresh reads the chain again.
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-subtle">{label}</div>
      <div className="mt-1 text-2xl font-bold tracking-tight">{hint && <span className="mr-1 text-sm font-medium text-subtle">{hint}</span>}{formatNumber(value)}</div>
    </Card>
  );
}
