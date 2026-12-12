"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity, Braces, Calculator, Play, Code2, Database, ExternalLink, FileCode2, FunctionSquare, History, Layers, ScanSearch, Search, Trash2,
} from "lucide-react";
import { getSettings } from "@/lib/store/settings";
import { api, ApiError } from "@/lib/client/api";
import { addLensHistory, clearLensHistory, lensHistory } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import { BRAND } from "@/lib/brand";
import { isNetworkId, type GnoNetwork } from "@/lib/gno/networks";
import { cn, formatNumber, formatUgnot, shortHash, timeAgo } from "@/lib/utils";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Card, CardBody, CardHeader } from "../ui/card";
import { EmptyState, ErrorState, Notice } from "../ui/states";
import { LoadingBlock, Spinner } from "../ui/spinner";
import { CopyButton, Field, Markdown, PageHeader } from "../ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { CodeView } from "../ui/code-view";
import { CallDialog } from "./call-dialog";

const PATH_RE = /^gno\.land\/[rpe]\/[a-z0-9_][a-z0-9_.\-/]*$/i;

function normalize(input: string): string {
  let s = input.trim();
  s = s.replace(/^https?:\/\/[^/]+\//, "gno.land/"); // gnoweb URL → path
  s = s.replace(/[$:].*$/, ""); // gnoweb render args / source suffix
  if (/^[rpe]\//.test(s)) s = `gno.land/${s}`;
  return s.replace(/\/+$/, "");
}

type Load<T> = { state: "idle" } | { state: "loading" } | { state: "ok"; data: T } | { state: "error"; error: string; status?: number };

function useLens<T>(network: string, op: string, params: Record<string, string> | null): [Load<T>, () => void] {
  const [s, setS] = React.useState<Load<T>>({ state: "idle" });
  const [tick, setTick] = React.useState(0);
  const key = params ? JSON.stringify(params) : null;
  React.useEffect(() => {
    if (!key) return setS({ state: "idle" });
    // Before settings hydrate, the default network is not the user's one.
    if (network !== getSettings().network) return;
    let alive = true;
    setS({ state: "loading" });
    api.lens<T>(network, op, JSON.parse(key)).then(
      (data) => alive && setS({ state: "ok", data }),
      (e: ApiError) => alive && setS({ state: "error", error: e.message, status: e.status }),
    );
    return () => {
      alive = false;
    };
  }, [network, op, key, tick]);
  return [s, () => setTick((t) => t + 1)];
}

export function NetworkCard() {
  const { network, status, statusError, statusLoading, refreshStatus } = useWorkspace();
  const [gp] = useLens<{ gas: string; price: string } | null>(network.id, "gasprice", {});
  return (
    <Card>
      <CardHeader icon={<Activity />} title="Network" description={network.description} actions={<Button size="sm" variant="ghost" onClick={refreshStatus}>Refresh</Button>} />
      <CardBody className="py-2">
        {statusLoading && !status && !statusError ? <LoadingBlock label="Contacting RPC…" className="px-0" /> : statusError ? (
          <ErrorState title={`${network.name} RPC unreachable`} message={<>{statusError}<br /><span className="font-mono">{network.rpcUrl}</span></>} />
        ) : status ? (
          <div>
            <Field label="Chain ID" mono>{status.chainId} {!status.chainIdMatches && <Badge tone="warning">expected {network.chainId}</Badge>}</Field>
            <Field label="Latest block" mono>#{formatNumber(status.latestBlockHeight)} <span className="text-subtle">· {timeAgo(status.latestBlockTime)}</span></Field>
            <Field label="Release" mono>{status.buildVersion ?? <span className="text-subtle">not reported by this node</span>}</Field>
            <Field label="Syncing">{status.catchingUp ? <Badge tone="warning">catching up</Badge> : <Badge tone="success">in sync</Badge>}</Field>
            <Field label="Min gas price" mono>{gp.state === "ok" && gp.data ? `${gp.data.price} per ${gp.data.gas} gas` : gp.state === "loading" ? "…" : "unavailable"}</Field>
            <Field label="RPC" mono>{network.rpcUrl}</Field>
            {network.indexerUrl && <Field label="Indexer" mono>{network.indexerUrl}</Field>}
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function LensView() {
  const router = useRouter();
  const params = useSearchParams();
  const { network, setNetwork } = useWorkspace();
  const urlPath = params.get("path") ?? "";
  const urlNet = params.get("network");
  const [input, setInput] = React.useState(urlPath);
  const [inputError, setInputError] = React.useState<string | null>(null);
  const [suggest, setSuggest] = React.useState<string[]>([]);
  const history = useStored(lensHistory, ["lens:history"], [] as string[]);

  React.useEffect(() => {
    if (urlNet && isNetworkId(urlNet) && urlNet !== network.id) setNetwork(urlNet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlNet]);
  React.useEffect(() => setInput(urlPath), [urlPath]);

  // prefix suggestions from vm/qpaths
  React.useEffect(() => {
    const v = normalize(input);
    if (!/^gno\.land\/[rpe]\/[\w.-]+\/?/.test(v) || v === urlPath) return setSuggest([]);
    const prefix = v.split("/").slice(0, 4).join("/");
    const t = setTimeout(() => {
      api.lens<string[]>(network.id, "paths", { prefix }).then(
        (list) => setSuggest(list.filter((p) => p.startsWith(v) && p !== v).slice(0, 8)),
        () => setSuggest([]),
      );
    }, 300);
    return () => clearTimeout(t);
  }, [input, network.id, urlPath]);

  const go = (raw: string) => {
    const p = normalize(raw);
    if (!PATH_RE.test(p) || p.includes("..")) {
      setInputError("Enter a package path such as gno.land/r/gnoland/home (or a gnoweb URL).");
      return;
    }
    setInputError(null);
    setSuggest([]);
    router.push(`/lens?network=${network.id}&path=${encodeURIComponent(p)}`);
  };

  const validPath = urlPath && PATH_RE.test(urlPath) ? urlPath : "";

  return (
    <div>
      <PageHeader icon={<ScanSearch />} title={BRAND.lens} description="Inspect realms and packages on-chain: Render output, source, functions, state and transactions." />
      <div className="space-y-4 p-6">
        <form onSubmit={(e) => { e.preventDefault(); go(input); }} className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
              <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="gno.land/r/… or a gnoweb URL" className="h-9 pl-8 font-mono text-[12.5px]" aria-label="Package path" />
              {suggest.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-md border border-border bg-elevated p-1 shadow-xl">
                  {suggest.map((s) => (
                    <button type="button" key={s} className="block w-full truncate rounded px-2 py-1 text-left font-mono text-xs hover:bg-hover cursor-pointer" onClick={() => go(s)}>{s}</button>
                  ))}
                </div>
              )}
            </div>
            <Button type="submit" variant="primary" size="lg">Inspect</Button>
          </div>
          {inputError && <p className="mt-1.5 text-xs text-danger">{inputError}</p>}
        </form>

        {history.data.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <History className="size-3.5 text-subtle" />
            {history.data.slice(0, 8).map((h) => (
              <button key={h} className="rounded border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-muted hover:text-fg cursor-pointer" onClick={() => go(h)}>{h.replace(/^gno\.land\//, "")}</button>
            ))}
            <Button size="icon-sm" variant="ghost" onClick={() => void clearLensHistory()} aria-label="Clear history"><Trash2 /></Button>
          </div>
        )}

        {validPath ? <PackageInspector key={`${network.id}:${validPath}`} network={network} path={validPath} initialTab={params.get("tab") ?? undefined} /> : (
          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <NetworkCard />
            <Card>
              <CardHeader icon={<Layers />} title="Start inspecting" description="Enter a package path above, or try one of these." />
              <CardBody className="space-y-1.5 text-xs">
                {["gno.land/r/gnoland/home", "gno.land/r/sys/users", "gno.land/p/nt/avl/v0"].map((p) => (
                  <button key={p} onClick={() => go(p)} className="block font-mono text-accent hover:underline cursor-pointer">{p}</button>
                ))}
                <p className="pt-2 text-muted">Examples are common genesis packages; availability depends on the network.</p>
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

interface Meta { path: string; status: string; creator?: string; height?: number; reason?: string }
interface DocFunc { name: string; crossing: boolean; signature: string; doc: string; params: { name: string; type: string }[]; results: { name: string; type: string }[]; file: string; line: string; type: string }
interface PkgDoc { package_path: string; package_doc: string; imports: string[] | null; funcs: DocFunc[] | null; types: { name: string; signature: string; doc: string }[] | null }
interface StateEntry { name: string; type: string; kind: "var" | "const"; exported: boolean; file: string; line: number; doc?: string; value?: string; size?: string; error?: string }

const TABS = ["render", "source", "functions", "state", "eval", "txs"];

function PackageInspector({ network, path, initialTab }: { network: GnoNetwork; path: string; initialTab?: string }) {
  const isPure = path.startsWith("gno.land/p/");
  const [txKey, setTxKey] = React.useState(0);
  const [meta] = useLens<Meta>(network.id, "meta", { path });
  const [files] = useLens<string[]>(network.id, "files", { path });
  const [storage] = useLens<{ storageBytes?: number; depositUgnot?: string; raw: string }>(network.id, "storage", { path });

  // Record successful lookups in history
  React.useEffect(() => {
    if (files.state === "ok") void addLensHistory(path);
  }, [files.state, path]);

  const notFound = (meta.state === "ok" && meta.data.status === "absent") || (files.state === "error" && files.status === 404 && meta.state !== "ok");
  if (meta.state === "loading" || (meta.state === "idle" && files.state === "loading")) return <Card><LoadingBlock label={`Loading ${path}…`} /></Card>;
  if (notFound)
    return <Card><EmptyState icon={<Search />} title="Package not found" description={<><span className="font-mono">{path}</span> does not exist on {network.name}. Check the path or switch network.</>} /></Card>;
  if (meta.state === "error" && files.state === "error")
    return <ErrorState title="Could not load package" message={`${meta.error}`} />;

  const webUrl = network.webUrl ? `${network.webUrl}/${path.replace(/^gno\.land\//, "")}` : undefined;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-mono text-sm font-medium">{path}</h2>
              <CopyButton text={path} />
              <Badge tone={isPure ? "info" : "success"}>{isPure ? "pure package" : path.startsWith("gno.land/e/") ? "ephemeral" : "realm"}</Badge>
              {meta.state === "ok" && <Badge tone={meta.data.status === "live" ? "success" : meta.data.status === "inert" ? "warning" : "neutral"}>{meta.data.status}</Badge>}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
              {meta.state === "ok" && meta.data.creator && <span>Creator <span className="font-mono text-fg">{meta.data.creator}</span></span>}
              {meta.state === "ok" && meta.data.height !== undefined && <span>Deployed at block <span className="font-mono text-fg">#{formatNumber(meta.data.height)}</span></span>}
              {meta.state === "ok" && !meta.data.creator && meta.data.status === "live" && <span>Genesis package (no creator recorded)</span>}
              {storage.state === "ok" && storage.data.storageBytes !== undefined && <span>Storage <span className="font-mono text-fg">{formatNumber(storage.data.storageBytes)} B</span> · deposit <span className="font-mono text-fg">{formatUgnot(storage.data.depositUgnot)}</span></span>}
              {files.state === "ok" && <span>{files.data.length} files</span>}
            </div>
            {meta.state === "ok" && meta.data.status === "inert" && <Notice tone="warning" className="mt-2">Inert (parked): the package was submitted but is not enabled. Mainnet and Onyx park new code until an approver type-checks it and runs init(); a valid package normally goes live within seconds, while one that fails those checks stays parked indefinitely. Parked packages cannot be read, rendered or called.{meta.data.reason && <> Chain reason: <span className="font-mono">{meta.data.reason}</span></>}</Notice>}
          </div>
          {webUrl && <Button asChild size="sm" variant="ghost"><a href={webUrl} target="_blank" rel="noreferrer">gnoweb<ExternalLink /></a></Button>}
        </div>
      </Card>

      <Tabs defaultValue={initialTab && TABS.includes(initialTab) && !(isPure && (initialTab === "render" || initialTab === "state")) ? initialTab : isPure ? "source" : "render"}>
        <Card>
          <TabsList>
            {!isPure && <TabsTrigger value="render"><Code2 />Render</TabsTrigger>}
            <TabsTrigger value="source"><FileCode2 />Source</TabsTrigger>
            <TabsTrigger value="functions"><FunctionSquare />Functions</TabsTrigger>
            {!isPure && <TabsTrigger value="state"><Database />State</TabsTrigger>}
            <TabsTrigger value="eval"><Calculator />Evaluate</TabsTrigger>
            <TabsTrigger value="txs"><Braces />Transactions</TabsTrigger>
          </TabsList>
          {!isPure && <TabsContent value="render"><RenderTab network={network} path={path} /></TabsContent>}
          <TabsContent value="source"><SourceTab network={network} path={path} files={files} /></TabsContent>
          <TabsContent value="functions"><FunctionsTab network={network} path={path} status={meta.state === "ok" ? meta.data.status : undefined} onCalled={() => setTxKey((k) => k + 1)} /></TabsContent>
          {!isPure && <TabsContent value="state"><StateTab network={network} path={path} /></TabsContent>}
          <TabsContent value="eval"><EvalTab network={network} path={path} /></TabsContent>
          <TabsContent value="txs"><TxsTab key={txKey} network={network} path={path} /></TabsContent>
        </Card>
      </Tabs>
    </div>
  );
}

function RenderTab({ network, path }: { network: GnoNetwork; path: string }) {
  const [sub, setSub] = React.useState("");
  const [applied, setApplied] = React.useState("");
  const [r, reload] = useLens<string>(network.id, "render", { path, sub: applied });
  const [raw, setRaw] = React.useState(false);
  return (
    <div>
      <form className="flex items-center gap-2 border-b border-border px-4 py-2" onSubmit={(e) => { e.preventDefault(); setApplied(sub); }}>
        <span className="font-mono text-xs text-subtle">Render(&quot;</span>
        <Input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="" className="h-7 max-w-sm font-mono text-xs" aria-label="Render path argument" />
        <span className="font-mono text-xs text-subtle">&quot;)</span>
        <Button size="sm" type="submit">Render</Button>
        <Button size="sm" variant="ghost" type="button" onClick={reload}>Reload</Button>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={raw} onChange={(e) => setRaw(e.target.checked)} className="accent-[var(--color-accent)]" />Raw Markdown</label>
      </form>
      <div className="p-4">
        {r.state === "loading" && <LoadingBlock label="Calling vm/qrender…" className="px-0" />}
        {r.state === "error" && <ErrorState title="Render failed" message={r.error.includes("not declared") || r.error.includes("Render") ? `${r.error} (the package may not define Render)` : r.error} />}
        {r.state === "ok" && (r.data.trim() === "" ? <div className="text-xs text-muted">Render returned an empty string.</div> : raw ? (
          <pre className="overflow-auto whitespace-pre-wrap rounded border border-border bg-code p-3 font-mono text-xs">{r.data}</pre>
        ) : (
          <Markdown onLink={(href) => {
            // Render links like "/r/foo:bar" or ":bar" stay inside the lens.
            if (href.startsWith(":")) { setSub(href.slice(1)); setApplied(href.slice(1)); return true; }
            return false;
          }}>{r.data}</Markdown>
        ))}
      </div>
    </div>
  );
}

function SourceTab({ network, path, files }: { network: GnoNetwork; path: string; files: Load<string[]> }) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const list = React.useMemo(() => (files.state === "ok" ? files.data : []), [files]);
  React.useEffect(() => {
    if (!selected && list.length) setSelected(list.find((f) => f.endsWith(".gno") && !f.endsWith("_test.gno")) ?? list[0]);
  }, [list, selected]);
  const [file] = useLens<string>(network.id, "file", selected ? { path, file: selected } : null);
  const matches = React.useMemo(() => {
    if (file.state !== "ok" || !search.trim()) return [];
    const q = search.toLowerCase();
    return file.data.split("\n").map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.toLowerCase().includes(q)).slice(0, 50);
  }, [file, search]);
  const [jump, setJump] = React.useState<number | undefined>();

  if (files.state === "loading") return <LoadingBlock label="Listing files (vm/qfile)…" />;
  if (files.state === "error") return <ErrorState className="m-4" title="Could not list files" message={files.error} />;
  if (!list.length) return <EmptyState title="No files" />;
  return (
    <div className="grid min-h-[480px] md:grid-cols-[220px_1fr]">
      <div className="border-b border-border md:border-b-0 md:border-r">
        {list.map((f) => (
          <button key={f} onClick={() => { setSelected(f); setJump(undefined); }} className={cn("block w-full truncate px-3 py-1.5 text-left font-mono text-xs cursor-pointer", f === selected ? "bg-hover text-fg" : "text-muted hover:bg-hover/50")}>{f}</button>
        ))}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <span className="font-mono text-xs">{selected}</span>
          {file.state === "ok" && <CopyButton text={file.data} label="Copy" />}
          <div className="relative ml-auto w-56">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-subtle" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search in file" className="h-7 pl-6 text-xs" />
          </div>
        </div>
        {matches.length > 0 && (
          <div className="max-h-32 overflow-y-auto border-b border-border bg-surface">
            {matches.map((m) => (
              <button key={m.n} onClick={() => setJump(m.n)} className="flex w-full gap-3 px-3 py-0.5 text-left font-mono text-[11px] hover:bg-hover cursor-pointer">
                <span className="w-8 text-right text-subtle">{m.n}</span><span className="truncate">{m.l.trim()}</span>
              </button>
            ))}
          </div>
        )}
        <div className="min-h-[440px] flex-1">
          {file.state === "loading" && <LoadingBlock />}
          {file.state === "error" && <ErrorState className="m-4" title="Could not load file" message={file.error} />}
          {file.state === "ok" && selected && <CodeView key={`${selected}:${jump ?? 0}`} path={selected} value={file.data} height={440} line={jump} />}
        </div>
      </div>
    </div>
  );
}

function FunctionsTab({ network, path, status, onCalled }: { network: GnoNetwork; path: string; status?: string; onCalled: () => void }) {
  const [doc] = useLens<PkgDoc>(network.id, "doc", { path });
  const [calling, setCalling] = React.useState<DocFunc | null>(null);
  if (doc.state === "loading" || doc.state === "idle") return <LoadingBlock label="Reading vm/qdoc…" />;
  if (doc.state === "error") return <ErrorState className="m-4" title="Could not read package documentation" message={doc.error} />;
  const funcs = (doc.data.funcs ?? []).filter((f) => /^[A-Z]/.test(f.name));
  const methods = funcs.filter((f) => f.type);
  const top = funcs.filter((f) => !f.type);
  return (
    <div className="divide-y divide-border">
      {doc.data.package_doc && <div className="px-4 py-3 text-xs text-muted"><Markdown>{doc.data.package_doc}</Markdown></div>}
      {doc.data.imports && doc.data.imports.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 text-xs"><span className="text-muted">Imports</span>{doc.data.imports.map((i) => <Badge key={i} tone="outline" className="font-mono">{i}</Badge>)}</div>
      )}
      {!top.length && !methods.length && <EmptyState title="No exported functions" />}
      {[...top, ...methods].map((f) => (
        <div key={`${f.type}.${f.name}`} className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-[12.5px] text-fg">{f.signature}</code>
            {f.crossing ? <Badge tone="warning">crossing · transaction</Badge> : !f.type ? <Badge tone="info">read-only query</Badge> : <Badge tone="outline">method on {f.type}</Badge>}
            <span className="ml-auto font-mono text-[11px] text-subtle">{f.file}:{f.line}</span>
            {f.crossing && !f.type && !network.readOnly && <Button size="sm" variant="secondary" onClick={() => setCalling(f)} aria-label={`Call ${f.name}`}><Play />Call</Button>}
          </div>
          {f.doc && <p className="mt-1 whitespace-pre-wrap text-xs text-muted">{f.doc.trim()}</p>}
          {f.crossing && !f.type && (
            <details className="mt-1.5 text-xs">
              <summary className="cursor-pointer text-subtle">gnokey command</summary>
              <CallCommand network={network} path={path} f={f} />
            </details>
          )}
        </div>
      ))}
      <div className="px-4 py-2 text-[11px] text-subtle">Crossing functions take <code className="font-mono">cur realm</code> and change state through a transaction (MsgCall){network.readOnly ? "" : ": Call signs one in Adena"}. Others can be evaluated read-only in the Evaluate tab.</div>
      {calling && <CallDialog open onOpenChange={(o) => !o && setCalling(null)} network={network} path={path} func={calling} status={status} onCalled={onCalled} />}
    </div>
  );
}

function CallCommand({ network, path, f }: { network: GnoNetwork; path: string; f: DocFunc }) {
  const args = f.params.filter((p) => p.type !== "realm").map((p) => `  -args "<${p.name}: ${p.type}>" \\`);
  const cmd = [
    "gnokey maketx call \\",
    `  -pkgpath ${path} \\`,
    `  -func ${f.name} \\`,
    ...args,
    "  -gas-fee 1000000ugnot -gas-wanted 5000000 \\",
    `  -broadcast -chainid ${network.chainId} -remote ${network.rpcUrl} \\`,
    "  <your-key-name>",
  ].join("\n");
  return (
    <div className="relative mt-1.5">
      <pre className="overflow-x-auto rounded border border-border bg-code p-2.5 pr-9 font-mono text-[11px]">{cmd}</pre>
      <CopyButton text={cmd} className="absolute right-1 top-1" />
      <p className="mt-1 text-[11px] text-subtle">Gas values are placeholders: simulate first with <code className="font-mono">-simulate only</code>.</p>
    </div>
  );
}

function StateTab({ network, path }: { network: GnoNetwork; path: string }) {
  const [s, reload] = useLens<{ entries: StateEntry[]; truncated: boolean }>(network.id, "state", { path });
  if (s.state === "loading" || s.state === "idle") return <LoadingBlock label="Reading declarations (vm/qdoc) and values (vm/qeval)…" />;
  if (s.state === "error") return <ErrorState className="m-4" title="Could not read state" message={s.error} />;
  const groups: [string, StateEntry[]][] = [
    ["Exported (public API)", s.data.entries.filter((e) => e.exported)],
    ["Unexported (internal)", s.data.entries.filter((e) => !e.exported)],
  ];
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2 text-[11px] text-muted">
        <span>All realm state is publicly readable on-chain. “Exported” only means other code can reference it by name.</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={reload}>Reload</Button>
      </div>
      {!s.data.entries.length && <EmptyState icon={<Database />} title="No package-level variables or constants" />}
      {groups.map(([label, list]) => list.length > 0 && (
        <div key={label}>
          <div className="bg-surface px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">{label}</div>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-border">
              {list.map((e) => (
                <tr key={e.name} className="align-top">
                  <td className="w-48 px-4 py-2"><div className="font-mono text-fg">{e.name}</div><div className="text-[10.5px] text-subtle">{e.kind}{e.file ? ` · ${e.file}:${e.line}` : ""}</div></td>
                  <td className="w-56 px-2 py-2 font-mono text-[11px] text-info">{e.type}</td>
                  <td className="px-2 py-2">
                    {e.error ? <span className="text-danger">{e.error}</span> : <code className="break-all font-mono text-[11.5px]">{e.value}</code>}
                    {e.size !== undefined && <div className="mt-0.5 text-[11px] text-muted">Size(): <span className="font-mono">{e.size}</span></div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {s.data.truncated && <Notice tone="info" className="m-3">Showing the first 60 declarations.</Notice>}
    </div>
  );
}

function EvalTab({ network, path }: { network: GnoNetwork; path: string }) {
  const [expr, setExpr] = React.useState("");
  const [results, setResults] = React.useState<{ expr: string; ok: boolean; out: string }[]>([]);
  const [busy, setBusy] = React.useState(false);
  const run = async () => {
    const e = expr.trim();
    if (!e) return;
    setBusy(true);
    try {
      const out = await api.lens<string>(network.id, "eval", { path, expr: e });
      setResults((r) => [{ expr: e, ok: true, out }, ...r].slice(0, 20));
    } catch (err) {
      setResults((r) => [{ expr: e, ok: false, out: (err as Error).message }, ...r].slice(0, 20));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="p-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <span className="self-center font-mono text-xs text-subtle">{path.split("/").pop()}.</span>
        <Input value={expr} onChange={(e) => setExpr(e.target.value)} placeholder='Value()  or  tokens.Size()  or  Render("")' className="font-mono text-xs" />
        <Button type="submit" disabled={busy || !expr.trim()}>{busy && <Spinner />}Evaluate</Button>
      </form>
      <p className="mt-1.5 text-[11px] text-subtle">Read-only evaluation with vm/qeval. Crossing functions cannot be evaluated; nothing is signed or stored.</p>
      <div className="mt-3 space-y-2">
        {results.map((r, i) => (
          <div key={i} className="rounded border border-border bg-surface p-2 font-mono text-xs">
            <div className="text-muted">&gt; {r.expr}</div>
            <div className={cn("mt-0.5 break-all", r.ok ? "text-fg" : "text-danger")}>{r.out}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface IndexedTx { hash: string; block_height: number; success: boolean; gas_used: number; gas_wanted: number; messages: { typeUrl: string; value: Record<string, unknown> }[]; response: { error: string } }

function TxsTab({ network, path }: { network: GnoNetwork; path: string }) {
  const [txs, reload] = useLens<IndexedTx[]>(network.id, "txs", { path });
  if (!network.indexerUrl) return <EmptyState title="No indexer" description={`${network.name} has no transaction indexer configured in GnoLabs.`} />;
  if (txs.state === "loading" || txs.state === "idle") return <LoadingBlock label="Querying tx-indexer…" />;
  if (txs.state === "error") return <ErrorState className="m-4" title="Indexer query failed" message={txs.error} action={<Button size="sm" onClick={reload}>Retry</Button>} />;
  if (!txs.data.length) return <EmptyState title="No indexed transactions" description="The indexer has no calls or deployments for this path." />;
  return (
    <table className="w-full text-xs">
      <thead className="bg-surface text-left text-[11px] text-subtle">
        <tr><th className="px-4 py-1.5 font-medium">Hash</th><th className="px-2 font-medium">Block</th><th className="px-2 font-medium">Message</th><th className="px-2 font-medium">Gas used</th><th className="px-2 font-medium">Result</th></tr>
      </thead>
      <tbody className="divide-y divide-border">
        {txs.data.map((t) => {
          const m = t.messages[0];
          const v = (m?.value ?? {}) as Record<string, unknown>;
          const label = m?.typeUrl === "exec" || v.func ? `call ${String(v.func ?? "")}` : m?.typeUrl === "add_package" || v.package ? "addpkg" : m?.typeUrl ?? "—";
          return (
            <tr key={t.hash} className="hover:bg-hover/30">
              <td className="px-4 py-1.5"><Link className="font-mono text-accent hover:underline" href={`/debugger?network=${network.id}&hash=${encodeURIComponent(t.hash)}`}>{shortHash(t.hash, 10)}</Link></td>
              <td className="px-2 font-mono">#{formatNumber(t.block_height)}</td>
              <td className="px-2 font-mono">{label}{t.messages.length > 1 ? ` +${t.messages.length - 1}` : ""}</td>
              <td className="px-2 font-mono">{formatNumber(t.gas_used)}</td>
              <td className="px-2">{t.success ? <Badge tone="success">success</Badge> : <Badge tone="danger">failed</Badge>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function LensFallback() {
  return <LoadingBlock label="Loading GnoLens…" />;
}

