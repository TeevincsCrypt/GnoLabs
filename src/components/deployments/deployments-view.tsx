"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Download, ExternalLink, RefreshCw, Rocket, Trash2 } from "lucide-react";
import { api } from "@/lib/client/api";
import { deleteDeployment, listDeployments, saveDeployment, uid } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import { NETWORKS, type NetworkId } from "@/lib/gno/networks";
import type { DeploymentRecord } from "@/lib/types";
import type { PkgMeta } from "@/lib/forge/verify";
import { formatNumber, shortHash, timeAgo } from "@/lib/utils";
import { useWallet } from "../providers/wallet";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Card, CardHeader } from "../ui/card";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { ConfirmDialog } from "../ui/dialog";
import { EmptyState, ErrorState } from "../ui/states";
import { LoadingBlock, Spinner } from "../ui/spinner";
import { CopyButton, PageHeader } from "../ui/misc";
import { DeployStatusBadge } from "../status";

interface TxLookup {
  height: string;
  execution: { success: boolean; gasUsed: number; gasWanted: number; errorMessage?: string };
  decoded: { messages: Record<string, unknown>[] } | { error: string };
}

/** Re-reads a deployment's state from the chain. */
async function recheck(d: DeploymentRecord): Promise<DeploymentRecord> {
  const next = { ...d, updatedAt: Date.now() };
  if (d.txHash) {
    try {
      const tx = await api.tx<TxLookup>(d.networkId, d.txHash);
      next.height = tx.height;
      next.gasUsed = tx.execution.gasUsed;
      if (!tx.execution.success) {
        next.status = "failed";
        next.error = tx.execution.errorMessage;
        return next;
      }
      next.status = "committed";
    } catch {
      // tx lookup failure is not proof of anything; fall through to meta
    }
  }
  try {
    const meta = await api.lens<PkgMeta>(d.networkId, "meta", { path: d.pkgPath });
    if (meta.status === "live") next.status = "live";
    else if (meta.status === "inert") next.status = "inert";
    else if (meta.status === "absent" && next.status !== "failed") next.status = d.status === "submitted" ? "submitted" : "unknown";
    if (meta.creator) next.creator = meta.creator;
  } catch {
    /* keep previous status */
  }
  return next;
}

export function DeploymentsView() {
  const { network } = useWorkspace();
  const wallet = useWallet();
  const { data, loading } = useStored(listDeployments, ["deployments"], [] as DeploymentRecord[]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [del, setDel] = React.useState<DeploymentRecord | null>(null);
  const [importHash, setImportHash] = React.useState("");
  const [importing, setImporting] = React.useState(false);

  const doRecheck = async (d: DeploymentRecord) => {
    setBusy(d.id);
    const n = await recheck(d);
    await saveDeployment(n);
    setBusy(null);
    toast(`Status: ${n.status}`);
  };

  const doImport = async () => {
    const h = importHash.trim();
    if (!h) return;
    setImporting(true);
    try {
      const tx = await api.tx<TxLookup & { hash: { base64: string } }>(network.id, h);
      if ("error" in tx.decoded) throw new Error(tx.decoded.error);
      const msg = tx.decoded.messages.find((m) => m["@type"] === "/vm.m_addpkg");
      if (!msg) throw new Error("This transaction does not contain a package deployment (MsgAddPackage).");
      const pkg = msg.package as { path?: string } | undefined;
      if (!pkg?.path) throw new Error("Could not read the package path from the transaction.");
      const rec: DeploymentRecord = {
        id: uid("d_"), networkId: network.id, chainId: network.chainId, pkgPath: pkg.path, creator: String(msg.creator ?? ""),
        method: "gnokey", txHash: tx.hash.base64, height: tx.height, gasUsed: tx.execution.gasUsed, gasWanted: tx.execution.gasWanted,
        status: tx.execution.success ? "committed" : "failed", error: tx.execution.errorMessage, createdAt: Date.now(), updatedAt: Date.now(),
      };
      await saveDeployment(tx.execution.success ? await recheck(rec) : rec);
      setImportHash("");
      toast.success(`Imported ${pkg.path}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const exportJson = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "gnostudio-deployments.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div>
      <PageHeader icon={<Rocket />} title="Deployments" description="Packages you deployed from this browser, with status read back from the chain." actions={data.length > 0 && <Button size="sm" variant="ghost" onClick={exportJson}><Download />Export JSON</Button>} />
      <div className="space-y-4 p-6">
        <Card>
          <CardHeader title="Import a deployment" description={`Deployed with gnokey? Paste the transaction hash to track it here (looked up on ${network.name}).`} />
          <form className="flex gap-2 p-3" onSubmit={(e) => { e.preventDefault(); void doImport(); }}>
            <Input value={importHash} onChange={(e) => setImportHash(e.target.value)} placeholder="Transaction hash" className="font-mono text-xs" />
            <Button type="submit" disabled={importing || !importHash.trim()}>{importing && <Spinner />}Import</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title={`Deployment records (${data.length})`} description="Stored in this browser. Re-check queries vm/qpkgmeta and the transaction on the deployment's network." />
          {loading ? <LoadingBlock /> : !data.length ? (
            <EmptyState icon={<Rocket />} title="No deployments yet" description="Deploy a project from GnoForge with Adena, or import a gnokey deployment by transaction hash." action={<Button asChild variant="secondary"><Link href="/forge">Open GnoForge</Link></Button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface text-left text-[11px] text-subtle">
                  <tr>
                    <th className="px-4 py-2 font-medium">Package</th>
                    <th className="px-2 font-medium">Network</th>
                    <th className="px-2 font-medium">Status</th>
                    <th className="px-2 font-medium">Transaction</th>
                    <th className="px-2 font-medium">Gas used</th>
                    <th className="px-2 font-medium">When</th>
                    <th className="px-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.map((d) => {
                    const net = NETWORKS[d.networkId as NetworkId];
                    return (
                      <tr key={d.id} className="align-top hover:bg-hover/20">
                        <td className="px-4 py-2.5">
                          <Link className="font-mono text-accent hover:underline" href={`/lens?network=${d.networkId}&path=${encodeURIComponent(d.pkgPath)}`}>{d.pkgPath}</Link>
                          <div className="mt-0.5 text-[11px] text-subtle">{d.projectName ? `${d.projectName} · ` : ""}via {d.method}</div>
                          {d.error && <div className="mt-0.5 text-[11px] text-danger">{d.error}</div>}
                        </td>
                        <td className="px-2 py-2.5">{net?.name ?? d.networkId}<div className="font-mono text-[10.5px] text-subtle">{d.chainId}</div></td>
                        <td className="px-2 py-2.5"><DeployStatusBadge status={d.status} /></td>
                        <td className="px-2 py-2.5">
                          {d.txHash ? (
                            <span className="inline-flex items-center gap-1">
                              <Link className="font-mono hover:text-accent" href={`/debugger?network=${d.networkId}&hash=${encodeURIComponent(d.txHash)}`}>{shortHash(d.txHash, 8)}</Link>
                              <CopyButton text={d.txHash} />
                            </span>
                          ) : <span className="text-subtle">—</span>}
                          {d.height && <div className="font-mono text-[10.5px] text-subtle">block #{formatNumber(d.height)}</div>}
                        </td>
                        <td className="px-2 py-2.5 font-mono">{d.gasUsed !== undefined ? formatNumber(d.gasUsed) : "—"}</td>
                        <td className="px-2 py-2.5 text-muted">{timeAgo(d.createdAt)}<div className="text-[10.5px] text-subtle">checked {timeAgo(d.updatedAt)}</div></td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right">
                          <Button size="icon" variant="ghost" onClick={() => doRecheck(d)} disabled={busy === d.id} aria-label="Re-check status">{busy === d.id ? <Spinner /> : <RefreshCw />}</Button>
                          {net?.webUrl && <Button asChild size="icon" variant="ghost"><a href={`${net.webUrl}/${d.pkgPath.replace(/^gno\.land\//, "")}`} target="_blank" rel="noreferrer" aria-label="Open in gnoweb"><ExternalLink /></a></Button>}
                          <Button size="icon" variant="ghost" onClick={() => setDel(d)} aria-label="Remove record"><Trash2 /></Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {wallet.connected && wallet.address && <AccountHistory address={wallet.address} />}
      </div>
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title="Remove this record?"
        description="This only removes GnoStudio's local record. The package stays on-chain; deployments are permanent."
        confirmLabel="Remove record"
        danger
        onConfirm={async () => { if (del) await deleteDeployment(del.id); setDel(null); }}
      />
    </div>
  );
}

interface IndexedTx { hash: string; block_height: number; success: boolean; gas_used: number; messages: { typeUrl: string; value: Record<string, unknown> }[] }

function AccountHistory({ address }: { address: string }) {
  const { network } = useWorkspace();
  const [s, setS] = React.useState<{ s: "loading" } | { s: "ok"; txs: IndexedTx[] | null; txError?: string } | { s: "error"; msg: string }>({ s: "loading" });
  React.useEffect(() => {
    setS({ s: "loading" });
    api.address<{ account: unknown; txs: IndexedTx[] | null; txError?: string }>(network.id, address).then(
      (d) => setS({ s: "ok", txs: d.txs, txError: d.txError }),
      (e: Error) => setS({ s: "error", msg: e.message }),
    );
  }, [network.id, address]);
  const deploys = s.s === "ok" && s.txs ? s.txs.filter((t) => t.messages.some((m) => (m.value as { package?: unknown }).package)) : [];
  return (
    <Card>
      <CardHeader title="On-chain deployments by your account" description={`MsgAddPackage transactions by ${address} on ${network.name}, from the tx-indexer`} />
      {s.s === "loading" ? <LoadingBlock /> : s.s === "error" ? <ErrorState className="m-3" title="Lookup failed" message={s.msg} /> : s.txError ? (
        <ErrorState className="m-3" title="Indexer unavailable" message={s.txError} />
      ) : !deploys.length ? (
        <EmptyState title="No package deployments found" description="The indexer returned no addpkg transactions for this account." />
      ) : (
        <div className="divide-y divide-border">
          {deploys.map((t) => {
            const pkg = (t.messages.find((m) => (m.value as { package?: unknown }).package)?.value as { package?: { path?: string } }).package;
            return (
              <div key={t.hash} className="flex items-center gap-3 px-4 py-2 text-xs">
                <span className="flex-1 font-mono">{pkg?.path}</span>
                {t.success ? <Badge tone="success">success</Badge> : <Badge tone="danger">failed</Badge>}
                <span className="font-mono text-subtle">#{formatNumber(t.block_height)}</span>
                <Link className="font-mono text-accent hover:underline" href={`/debugger?network=${network.id}&hash=${encodeURIComponent(t.hash)}`}>{shortHash(t.hash, 8)}</Link>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
