"use client";
import * as React from "react";
import Link from "next/link";
import { Bot, Bug, Code2, FlaskConical, Hammer, LayoutDashboard, Plus, Rocket, ScanSearch, ShieldCheck, Terminal, Wallet, Workflow } from "lucide-react";
import { listBuilds, listDeployments, listProjects, listReports } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import { BRAND } from "@/lib/brand";
import type { BuildRecord, DeploymentRecord, DevReport, Project } from "@/lib/types";
import { formatUgnot, shortHash, timeAgo, ugnotFromCoins } from "@/lib/utils";
import { useWorkspace } from "../providers/workspace";
import { useWallet, walletNetworkLabel } from "../providers/wallet";
import { Button } from "../ui/button";
import { Card, CardBody, CardHeader } from "../ui/card";
import { Badge } from "../ui/badge";
import { EmptyState } from "../ui/states";
import { LoadingBlock } from "../ui/spinner";
import { PageHeader } from "../ui/misc";
import { DeployStatusBadge, Dot, ExecStatusBadge } from "../status";
import { NetworkCard } from "../lens/lens-view";
import { NewProjectDialog } from "../forge/new-project";

export function Overview() {
  const projects = useStored(listProjects, ["projects"], [] as Project[]);
  const builds = useStored(listBuilds, ["builds"], [] as BuildRecord[]);
  const deployments = useStored(listDeployments, ["deployments"], [] as DeploymentRecord[]);
  const reports = useStored(listReports, ["reports"], [] as DevReport[]);
  const { health, healthError } = useWorkspace();
  const wallet = useWallet();
  const { network } = useWorkspace();
  const [newOpen, setNewOpen] = React.useState(false);

  const actions = [
    { label: "New project", icon: Plus, onClick: () => setNewOpen(true) },
    { label: `Open ${BRAND.forge}`, icon: Hammer, href: "/forge" },
    { label: `Inspect a realm`, icon: ScanSearch, href: "/lens" },
    { label: "Debug a transaction", icon: Bug, href: "/debugger" },
    { label: "Analyze security", icon: ShieldCheck, href: "/security" },
  ];

  return (
    <div>
      <PageHeader icon={<LayoutDashboard />} title="Overview" description={`${BRAND.tagline} Your workspace at a glance; everything here is real data from this browser, the toolchain and the chain.`} />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2">
          {actions.map((a) =>
            a.href ? (
              <Button key={a.label} asChild variant="secondary"><Link href={a.href}><a.icon />{a.label}</Link></Button>
            ) : (
              <Button key={a.label} variant="primary" onClick={a.onClick}><a.icon />{a.label}</Button>
            ),
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader icon={<Terminal />} title="Toolchain" description="gno fmt / lint / test" />
            <CardBody className="space-y-1.5 text-xs">
              {!health && !healthError ? <LoadingBlock className="px-0 py-1" /> : healthError ? <span className="text-danger">{healthError}</span> : (
                <>
                  <div className="flex items-center gap-2"><Dot tone={health!.exec.available ? "ok" : "err"} />{health!.exec.available ? "Available" : "Unavailable"} <Badge tone="outline">{health!.exec.mode}</Badge>{health!.exec.version && <span className="font-mono text-subtle">{health!.exec.version}</span>}</div>
                  <div className="text-muted">{health!.exec.detail}</div>
                  {health!.exec.requiresToken && <div className="text-warning">Execution requires a token (Settings).</div>}
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader icon={<Bot />} title="AI assistant" description="Groq, server-side" />
            <CardBody className="space-y-1.5 text-xs">
              {!health ? <LoadingBlock className="px-0 py-1" /> : health.ai.configured ? (
                <div className="flex items-center gap-2"><Dot tone="ok" />Configured <span className="font-mono text-subtle">{health.ai.model}</span></div>
              ) : (
                <><div className="flex items-center gap-2"><Dot tone="idle" />Not configured</div><div className="text-muted">Set GROQ_API_KEY on the server to enable explanations, fixes and reviews.</div></>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader icon={<Wallet />} title="Wallet" description="Adena" />
            <CardBody className="space-y-1.5 text-xs">
              {wallet.installed === null ? <LoadingBlock className="px-0 py-1" label="Detecting…" /> : !wallet.installed ? (
                <div className="text-muted">Adena is not installed. You can still deploy with the gnokey workflow.</div>
              ) : !wallet.connected ? (
                <div className="flex items-center gap-2"><Dot tone="idle" />Not connected <Button size="sm" variant="secondary" onClick={wallet.connect}>Connect</Button></div>
              ) : (
                <>
                  <div className="flex items-center gap-2"><Dot tone={wallet.chainId === network.chainId ? "ok" : "warn"} /><span className="break-all font-mono">{wallet.address}</span></div>
                  <div className="text-muted">{walletNetworkLabel(wallet.chainId)} · {formatUgnot(ugnotFromCoins(wallet.coins))} (reported by Adena)</div>
                  {wallet.chainId !== network.chainId && <div className="text-warning">Wallet network differs from {network.name}.</div>}
                </>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader icon={<Code2 />} title="Recent projects" actions={<Button asChild size="sm" variant="ghost"><Link href="/forge">All</Link></Button>} />
            {projects.loading ? <LoadingBlock /> : !projects.data.length ? (
              <EmptyState title="No projects yet" description="Create a project from one of six verified templates." action={<Button size="sm" variant="primary" onClick={() => setNewOpen(true)}><Plus />New project</Button>} />
            ) : (
              <div className="divide-y divide-border">
                {projects.data.slice(0, 5).map((p) => (
                  <Link key={p.id} href={`/forge/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 text-xs hover:bg-hover/30">
                    <Code2 className="size-3.5 text-accent" />
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.name}</div><div className="truncate font-mono text-[11px] text-subtle">{p.pkgPath}</div></div>
                    <span className="text-subtle">{timeAgo(p.updatedAt)}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
          <NetworkCard />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader icon={<FlaskConical />} title="Recent builds & tests" description="Each entry is a real gno run" />
            {builds.loading ? <LoadingBlock /> : !builds.data.length ? (
              <EmptyState title="No builds yet" description="Compile or test a project in GnoForge." />
            ) : (
              <div className="divide-y divide-border">
                {builds.data.slice(0, 8).map((b) => (
                  <Link key={b.id} href={`/forge/${b.projectId}`} className="flex items-center gap-3 px-4 py-2 text-xs hover:bg-hover/30">
                    <span className="w-10 font-mono text-muted">{b.action === "lint" ? "lint" : b.action}</span>
                    <span className="min-w-0 flex-1 truncate">{b.projectName}</span>
                    {b.action === "test" && b.passed !== undefined && <span className="font-mono text-[11px] text-muted">{b.passed}✓ {b.failed ? `${b.failed}✗` : ""}</span>}
                    <ExecStatusBadge status={b.status} action={b.action} />
                    <span className="w-16 text-right text-subtle">{timeAgo(b.createdAt)}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHeader icon={<Rocket />} title="Recent deployments" actions={<Button asChild size="sm" variant="ghost"><Link href="/deployments">All</Link></Button>} />
            {deployments.loading ? <LoadingBlock /> : !deployments.data.length ? (
              <EmptyState title="No deployments yet" description="Deploy a project to mainnet or Onyx from GnoForge." />
            ) : (
              <div className="divide-y divide-border">
                {deployments.data.slice(0, 6).map((d) => (
                  <div key={d.id} className="flex items-center gap-3 px-4 py-2 text-xs">
                    <Link className="min-w-0 flex-1 truncate font-mono text-accent hover:underline" href={`/lens?network=${d.networkId}&path=${encodeURIComponent(d.pkgPath)}`}>{d.pkgPath}</Link>
                    {d.txHash && <Link className="font-mono text-subtle hover:text-fg" href={`/debugger?network=${d.networkId}&hash=${encodeURIComponent(d.txHash)}`}>{shortHash(d.txHash, 6)}</Link>}
                    <DeployStatusBadge status={d.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {reports.data.length > 0 && (
          <Card>
            <CardHeader icon={<Workflow />} title="Recent loop reports" />
            <div className="divide-y divide-border">
              {reports.data.slice(0, 5).map((r) => {
                const failed = r.steps.filter((s) => s.status === "failure").length;
                const passed = r.steps.filter((s) => s.status === "success").length;
                return (
                  <Link key={r.id} href={`/forge/${r.projectId}`} className="flex items-center gap-3 px-4 py-2 text-xs hover:bg-hover/30">
                    <span className="min-w-0 flex-1 truncate">{r.projectName}</span>
                    <span className="text-success">{passed} passed</span>
                    {failed > 0 && <span className="text-danger">{failed} failed</span>}
                    {r.deployment && <DeployStatusBadge status={r.deployment.status} />}
                    <span className="text-subtle">{timeAgo(r.createdAt)}</span>
                  </Link>
                );
              })}
            </div>
          </Card>
        )}
      </div>
      <NewProjectDialog open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}
