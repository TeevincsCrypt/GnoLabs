"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Rocket, ShieldCheck, Terminal, Wallet, XCircle } from "lucide-react";
import { api } from "@/lib/client/api";
import { addPackage } from "@/lib/wallet/adena";
import { addressNamespacePath, canDeployUnder, checkPkgPath } from "@/lib/gno/pkgpath";
import { DEPLOY_MEMO, deploymentFiles, feeFor, gnokeyCommand, packageNameOf, totalBytes } from "@/lib/forge/deploy";
import { verifyDeployment, waitForLive, type PkgMeta, type Verification } from "@/lib/forge/verify";
import { saveDeployment, uid } from "@/lib/store/db";
import { useSettings } from "@/lib/store/settings";
import type { DeploymentRecord, ExecResult, Project } from "@/lib/types";
import { formatNumber, formatUgnot, ugnotFromCoins } from "@/lib/utils";
import { useWallet } from "../providers/wallet";
import { useWorkspace } from "../providers/workspace";
import { Dialog, DialogContent } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { ErrorState, Notice } from "../ui/states";
import { Spinner } from "../ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { CopyButton, Field } from "../ui/misc";
import { DeployStatusBadge, ExecStatusBadge } from "../status";
import { testSummary } from "@/lib/forge/pipeline";

type Phase = "configure" | "signing" | "done";

export function DeployDialog({
  open, onOpenChange, project, exec, onDeployed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: Project;
  exec: (action: "lint" | "test") => Promise<ExecResult>;
  onDeployed: (r: DeploymentRecord, verification?: Verification) => void;
}) {
  const { network, health } = useWorkspace();
  const wallet = useWallet();
  const settings = useSettings();
  const name = project.pkgPath.split("/").pop() ?? "realm";

  const [pkgPath, setPkgPath] = React.useState("");
  const [gasWanted, setGasWanted] = React.useState(settings.deployGasWanted);
  const [fee, setFee] = React.useState<number | "">("");
  const [feeBasis, setFeeBasis] = React.useState("");
  const [existing, setExisting] = React.useState<PkgMeta | null | "error">(null);
  const [checks, setChecks] = React.useState<{ lint?: ExecResult; test?: ExecResult; running: boolean }>({ running: false });
  const [balance, setBalance] = React.useState<number | undefined>();
  const [authorized, setAuthorized] = React.useState(false);
  const [realFundsOk, setRealFundsOk] = React.useState(false);
  const [phase, setPhase] = React.useState<Phase>("configure");
  const [record, setRecord] = React.useState<DeploymentRecord | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [live, setLive] = React.useState<PkgMeta | undefined>();

  // reset on open
  React.useEffect(() => {
    if (!open) return;
    setPhase("configure");
    setRecord(null);
    setError(null);
    setAuthorized(false);
    setRealFundsOk(false);
    setLive(undefined);
    setChecks({ running: false });
    setGasWanted(settings.deployGasWanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  React.useEffect(() => {
    if (open && wallet.address) setPkgPath(addressNamespacePath(wallet.address, name));
    else if (open) setPkgPath(project.pkgPath);
  }, [open, wallet.address, name, project.pkgPath]);

  // gas price → fee
  React.useEffect(() => {
    if (!open) return;
    api.lens<{ gas: string; price: string } | null>(network.id, "gasprice").then(
      (gp) => {
        const f = feeFor(gasWanted, gp);
        if (f) {
          setFee(f.fee);
          setFeeBasis(f.basis);
        } else {
          setFeeBasis("The chain did not return a gas price. Enter the fee manually.");
        }
      },
      () => setFeeBasis("Could not query the gas price. Enter the fee manually."),
    );
  }, [open, network.id, gasWanted]);

  // balance from chain (not from wallet cache)
  React.useEffect(() => {
    if (!open || !wallet.address) return;
    api.lens<{ coins?: string } | null>(network.id, "account", { address: wallet.address }).then(
      (a) => setBalance(a ? ugnotFromCoins(a.coins) : 0),
      () => setBalance(undefined),
    );
  }, [open, network.id, wallet.address]);

  // does the path already exist?
  const pathCheck = checkPkgPath(pkgPath);
  React.useEffect(() => {
    if (!open || !pathCheck.ok) return;
    setExisting(null);
    const t = setTimeout(() => {
      api.lens<PkgMeta>(network.id, "meta", { path: pkgPath }).then(setExisting, () => setExisting("error"));
    }, 400);
    return () => clearTimeout(t);
  }, [open, pkgPath, network.id, pathCheck.ok]);

  const runChecks = async () => {
    setChecks({ running: true });
    const lint = await exec("lint");
    if (lint.status !== "success") return setChecks({ lint, running: false });
    const test = await exec("test");
    setChecks({ lint, test, running: false });
  };
  React.useEffect(() => {
    if (open && health?.exec.available) void runChecks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const files = deploymentFiles(project.files, pkgPath);
  const bytes = totalBytes(files);
  const namespace = wallet.address ? canDeployUnder(pkgPath, wallet.address) : { ok: false, reason: "Connect a wallet." };
  const checksPassed = checks.lint?.status === "success" && checks.test?.status === "success";
  const failingTests = checks.test?.tests?.some((t) => t.status === "fail");
  const wrongNetwork = wallet.connected && wallet.chainId !== network.chainId;
  const meta = existing && existing !== "error" ? existing : null;
  // A parked (inert) path accepts a resubmission from the address that submitted it.
  const resubmit = meta?.status === "inert" && (!meta.creator || meta.creator === wallet.address);
  const pathTaken = Boolean(meta && meta.status !== "absent" && !resubmit);
  const feeNum = typeof fee === "number" ? fee : NaN;
  const pkgName = packageNameOf(files, pkgPath);
  const nameMatches = pathCheck.name === pkgName;

  const blockers: string[] = [];
  if (network.readOnly) blockers.push(`${network.name} is read-only in GnoLabs.`);
  if (!wallet.installed) blockers.push("Install the Adena wallet extension, or use the gnokey workflow.");
  else if (!wallet.connected) blockers.push("Connect Adena.");
  if (wrongNetwork) blockers.push(`Adena is on ${wallet.chainId}; switch it to ${network.chainId}.`);
  if (!pathCheck.ok) blockers.push(pathCheck.errors[0]);
  else if (!nameMatches) blockers.push(`The package is named "${pkgName}" but the path ends in "${pathCheck.name}". They must match.`);
  if (pathTaken) blockers.push(meta?.status === "inert" ? `${pkgPath} holds a parked package submitted by another address (${meta.creator}). Choose another path.` : `${pkgPath} already exists on ${network.name} (${meta?.status}). Package paths are immutable: choose another name.`);
  if (!health?.exec.available) blockers.push("The gno toolchain is unavailable, so the package cannot be checked before deployment.");
  else if (!checksPassed) blockers.push(checks.running ? "Pre-deploy checks are running." : "The package must compile and its tests must pass.");
  if (!Number.isFinite(feeNum) || feeNum <= 0) blockers.push("Set a gas fee.");
  if (!Number.isFinite(gasWanted) || gasWanted < 100_000) blockers.push("Set gas wanted (at least 100,000).");
  if (balance !== undefined && Number.isFinite(feeNum) && balance < feeNum) blockers.push(`Balance (${formatUgnot(balance)}) is lower than the fee. ${network.faucetUrl ? "Use the faucet first." : "Fund the account first."}`);

  const submit = async () => {
    if (!wallet.address) return;
    setError(null);
    setPhase("signing");
    const rec: DeploymentRecord = {
      id: uid("d_"), projectId: project.id, projectName: project.name, networkId: network.id, chainId: network.chainId,
      pkgPath, creator: wallet.address, method: "adena", status: "submitted", gasWanted, createdAt: Date.now(), updatedAt: Date.now(),
    };
    try {
      const res = await addPackage({
        creator: wallet.address, pkgName, pkgPath, files, gasWanted, gasFee: feeNum,
        network: { chainId: network.chainId, rpcUrl: network.rpcUrl },
        memo: DEPLOY_MEMO,
      });
      const check = res.check_tx?.ResponseBase;
      const deliver = res.deliver_tx?.ResponseBase;
      rec.txHash = res.hash || undefined;
      rec.height = res.height && res.height !== "0" ? res.height : undefined;
      rec.gasUsed = res.deliver_tx?.GasUsed ? Number(res.deliver_tx.GasUsed) : undefined;
      const err = check?.Error ?? deliver?.Error;
      if (err) {
        rec.status = "failed";
        rec.error = (err.value as string) || (check?.Log || deliver?.Log || "").split("\n")[0] || String(err["@type"]);
      } else {
        rec.status = "committed";
      }
    } catch (e) {
      // Rejected in Adena or failed before broadcast: nothing was signed or sent.
      setError((e as Error).message);
      setPhase("configure");
      return;
    }
    rec.updatedAt = Date.now();
    await saveDeployment(rec);
    setRecord(rec);
    setPhase("done");
    onDeployed(rec);
    if (rec.status === "committed") {
      const meta = await waitForLive(network.id, pkgPath, 90_000, (m) => setLive(m));
      const v = await verifyDeployment(network.id, pkgPath, files.map((f) => f.path));
      const updated: DeploymentRecord = {
        ...rec,
        status: meta?.status === "live" ? "live" : meta?.status === "inert" ? "inert" : rec.status,
        updatedAt: Date.now(),
      };
      setLive(meta);
      setRecord(updated);
      await saveDeployment(updated);
      onDeployed(updated, v);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => phase !== "signing" && onOpenChange(o)}>
      <DialogContent wide title={`Deploy to ${network.name}`} description={<>MsgAddPackage on chain <span className="font-mono">{network.chainId}</span>. Package paths are permanent; deployed code cannot be changed.</>}>
        <Tabs defaultValue="adena">
          <TabsList className="-mx-5 -mt-2 mb-4 px-5">
            <TabsTrigger value="adena"><Wallet />Adena wallet</TabsTrigger>
            <TabsTrigger value="gnokey"><Terminal />gnokey (CLI)</TabsTrigger>
          </TabsList>

          <TabsContent value="adena">
            {phase === "done" && record ? (
              <DeployResult record={record} live={live} network={network} />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="pkgpath">Package path</Label>
                    <Input id="pkgpath" value={pkgPath} onChange={(e) => setPkgPath(e.target.value.trim())} className="font-mono text-[12px]" disabled={phase === "signing"} />
                    {wallet.address && !namespace.ok && pathCheck.ok && <p className="text-[11px] text-warning">{namespace.reason} The chain rejects paths you do not own.</p>}
                    {pathCheck.ok && existing === null && <p className="flex items-center gap-1.5 text-[11px] text-muted"><Spinner className="size-3" />Checking path on {network.name}…</p>}
                    {existing && existing !== "error" && existing.status === "absent" && <p className="text-[11px] text-success">Path is free on {network.name}.</p>}
                    {existing === "error" && <p className="text-[11px] text-warning">Could not check whether the path exists.</p>}
                    {resubmit && <p className="text-[11px] text-warning">A parked package is waiting at this path{meta?.creator ? " from your address" : ""}. Deploying again replaces it{meta?.creator ? "" : "; the chain accepts this only from the address that submitted it"}.</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="gw">Gas wanted</Label>
                      <Input id="gw" type="number" min={100000} step={1000000} value={gasWanted} onChange={(e) => setGasWanted(Number(e.target.value))} className="font-mono" disabled={phase === "signing"} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fee">Gas fee (ugnot)</Label>
                      <Input id="fee" type="number" min={1} value={fee} onChange={(e) => setFee(e.target.value === "" ? "" : Number(e.target.value))} className="font-mono" disabled={phase === "signing"} />
                    </div>
                  </div>
                  <p className="text-[11px] text-subtle">{feeBasis} A storage deposit for the package’s stored bytes is also charged from your balance; it is reported after deployment.</p>

                  <div className="rounded-md border border-border">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs">
                      <span className="flex items-center gap-1.5 font-medium"><ShieldCheck className="size-3.5 text-muted" />Pre-deploy checks</span>
                      <Button size="sm" variant="ghost" onClick={runChecks} disabled={checks.running || !health?.exec.available}>{checks.running ? <Spinner /> : null}Re-run</Button>
                    </div>
                    <div className="space-y-1.5 px-3 py-2 text-xs">
                      {!health?.exec.available && <div className="text-warning">Toolchain unavailable: {health?.exec.detail}</div>}
                      {checks.running && !checks.lint && <div className="flex items-center gap-2 text-muted"><Spinner />Running gno lint…</div>}
                      {checks.lint && <div className="flex items-center justify-between"><span>Compile (gno lint)</span><ExecStatusBadge status={checks.lint.status} action="lint" /></div>}
                      {checks.running && checks.lint && !checks.test && <div className="flex items-center gap-2 text-muted"><Spinner />Running gno test…</div>}
                      {checks.test && <div className="flex items-center justify-between"><span>Tests: {testSummary(checks.test)}</span><ExecStatusBadge status={checks.test.status} action="test" /></div>}
                      {failingTests && <div className="text-danger">Fix failing tests before deploying.</div>}
                      {checks.test?.status === "success" && !checks.test.tests?.length && <div className="text-warning">The package has no tests.</div>}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-md border border-border px-3 py-1">
                    <Field label="Network">{network.name} <span className="font-mono text-subtle">({network.chainId})</span></Field>
                    <Field label="Creator" mono>{wallet.address ?? "—"}</Field>
                    <Field label="Balance">{balance === undefined ? "—" : formatUgnot(balance)}</Field>
                    <Field label="Package name" mono>{pkgName}</Field>
                    <Field label="Files">{files.length} files · {formatNumber(bytes)} bytes</Field>
                    <Field label="Max fee">{Number.isFinite(feeNum) ? `${formatNumber(feeNum)} ugnot (${formatUgnot(feeNum)})` : "—"}</Field>
                  </div>
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted">Files included</summary>
                    <ul className="mt-1 space-y-0.5 font-mono text-[11px]">{files.map((f) => <li key={f.path}>{f.path}</li>)}</ul>
                  </details>

                  {wrongNetwork && (
                    <Notice tone="warning">
                      Adena is on <span className="font-mono">{wallet.chainId}</span>.{" "}
                      <Button size="sm" variant="secondary" onClick={() => wallet.switchTo({ chainId: network.chainId, name: network.name, rpcUrl: network.rpcUrl })}>Switch Adena to {network.name}</Button>
                    </Notice>
                  )}
                  {!wallet.connected && wallet.installed && <Button variant="primary" onClick={wallet.connect}><Wallet />Connect Adena</Button>}

                  {blockers.length > 0 ? (
                    <Notice tone="warning"><ul className="list-disc space-y-0.5 pl-4">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></Notice>
                  ) : (
                    <div className="space-y-2">
                      <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-surface p-3 text-xs">
                        <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
                        <span className="min-w-0 [overflow-wrap:anywhere]">I authorize deploying <span className="font-mono">{pkgPath}</span> to {network.name}. Adena will show the transaction for my final approval, and the fee and storage deposit are paid from my account.</span>
                      </label>
                      {network.realFunds && <RealFundsConfirm network={network} checked={realFundsOk} onChange={setRealFundsOk} action="deployment" />}
                    </div>
                  )}
                  {error && <ErrorState title="Not deployed" message={error} />}
                  <Button variant="primary" size="lg" className="w-full" disabled={blockers.length > 0 || !authorized || (network.realFunds && !realFundsOk) || phase === "signing"} onClick={submit}>
                    {phase === "signing" ? <><Spinner className="text-white" />Waiting for Adena approval…</> : <><Rocket />Review &amp; sign in Adena</>}
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="gnokey">
            <GnokeyGuide network={network} pkgPath={pkgPath || project.pkgPath} gasWanted={gasWanted} fee={Number.isFinite(feeNum) ? feeNum : undefined} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/** The second confirmation asked on networks where transactions spend real tokens. */
export function RealFundsConfirm({ network, checked, onChange, action }: { network: { name: string; chainId: string }; checked: boolean; onChange: (v: boolean) => void; action: "deployment" | "call" }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-md border border-warning/40 bg-warning-muted p-3 text-xs">
      <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        I understand this {action} is on <strong>{network.name}</strong> (<span className="font-mono">{network.chainId}</span>): it spends real GNOT, it is public and permanent
        {action === "deployment" ? ", and the package can never be changed or removed" : ""}. I have tested it on a testnet or a local node.
      </span>
    </label>
  );
}

function DeployResult({ record, live, network }: { record: DeploymentRecord; live?: PkgMeta; network: { id: string; name: string; webUrl?: string } }) {
  const ok = record.status !== "failed";
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        {ok ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-danger" />}
        {ok ? "Transaction committed" : "Transaction failed"}
        <DeployStatusBadge status={record.status} />
      </div>
      <div className="rounded-md border border-border px-3 py-1">
        <Field label="Package" mono>{record.pkgPath}</Field>
        {record.txHash && <Field label="Tx hash" mono><span className="inline-flex items-center gap-1">{record.txHash}<CopyButton text={record.txHash} /></span></Field>}
        {record.height && <Field label="Height" mono>{record.height}</Field>}
        {record.gasUsed !== undefined && <Field label="Gas used" mono>{formatNumber(record.gasUsed)} / {formatNumber(record.gasWanted)}</Field>}
        {record.error && <Field label="Error"><span className="text-danger">{record.error}</span></Field>}
        {ok && <Field label="On-chain status">{live ? <span className="font-mono">{live.status}</span> : <span className="inline-flex items-center gap-1.5 text-muted"><Spinner className="size-3" />Checking vm/qpkgmeta…</span>}</Field>}
      </div>
      {live?.status === "inert" && <Notice tone="warning">The package is inert (parked). {network.name} does not type-check at submission: its approver checks the package and enables it, usually within seconds. A package still parked after a minute either waits on a parked import (re-checked for about 10 minutes) or failed the approver’s checks; lint it against the chain’s release and redeploy to the same path with the same key. Re-check any time from Deployments.</Notice>}
      <div className="flex flex-wrap gap-2">
        {record.txHash && <Button asChild variant="secondary"><Link href={`/debugger?network=${network.id}&hash=${encodeURIComponent(record.txHash)}`}>Open in Debugger</Link></Button>}
        {ok && <Button asChild variant="secondary"><Link href={`/lens?network=${network.id}&path=${encodeURIComponent(record.pkgPath)}`}>Inspect in GnoLens</Link></Button>}
        {ok && record.pkgPath.startsWith("gno.land/r/") && <Button asChild variant="secondary"><Link href={`/lens?network=${network.id}&path=${encodeURIComponent(record.pkgPath)}&tab=functions`}>Call a function</Link></Button>}
        {ok && network.webUrl && <Button asChild variant="ghost"><a href={`${network.webUrl}/${record.pkgPath.replace(/^gno\.land\//, "")}`} target="_blank" rel="noreferrer">gnoweb<ExternalLink /></a></Button>}
      </div>
    </div>
  );
}

function GnokeyGuide({ network, pkgPath, gasWanted, fee }: { network: { chainId: string; rpcUrl: string; name: string; readOnly: boolean; realFunds?: boolean; faucetUrl?: string; id: string; description: string; webUrl?: string; indexerUrl?: string }; pkgPath: string; gasWanted: number; fee?: number }) {
  const net = network as Parameters<typeof gnokeyCommand>[0]["net"];
  const sim = gnokeyCommand({ net, pkgPath, gasWanted, fee: fee ?? 0, simulateOnly: true });
  const real = gnokeyCommand({ net, pkgPath, gasWanted, fee: fee ?? 0 });
  return (
    <div className="space-y-4 text-xs">
      <Notice tone="info">Use this if you prefer the CLI or a hardware-backed key. GnoLabs never handles your keys: commands run on your machine and gnokey asks for your password locally.</Notice>
      {network.readOnly && <Notice tone="warning">{network.name} is read-only in GnoLabs; these commands are shown for reference only.</Notice>}
      <ol className="list-decimal space-y-3 pl-4">
        <li>Export the project (Download in GnoForge) and unzip it, or copy the package files into a folder. Make sure <span className="font-mono">gnomod.toml</span> declares <span className="font-mono">module = &quot;{pkgPath}&quot;</span>.</li>
        <li>
          Dry run to see the real gas usage (nothing is broadcast):
          <CodeBlock code={sim} />
        </li>
        <li>
          Deploy, adjusting <span className="font-mono">-gas-wanted</span> / <span className="font-mono">-gas-fee</span> from the dry run:
          <CodeBlock code={real} />
        </li>
        <li>Paste the transaction hash gnokey prints into the Debugger, and inspect the package in GnoLens.</li>
      </ol>
      {network.realFunds && <Notice tone="warning">{network.name} spends real GNOT and has no faucet. Test the same commands on Onyx first.</Notice>}
      {network.faucetUrl && <p className="text-muted">Need testnet GNOT? <a className="text-accent underline" href={network.faucetUrl} target="_blank" rel="noreferrer">{network.faucetUrl}</a></p>}
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="relative mt-1.5">
      <pre className="overflow-x-auto rounded-md border border-border bg-code p-3 pr-10 font-mono text-[11.5px] leading-relaxed">{code}</pre>
      <CopyButton text={code} className="absolute right-1.5 top-1.5" />
    </div>
  );
}
