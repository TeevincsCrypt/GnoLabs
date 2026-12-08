"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertOctagon, Bot, Bug, CheckCircle2, ExternalLink, FileWarning, ListTree, ScrollText, Search, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { isNetworkId } from "@/lib/gno/networks";
import { cn, formatNumber, timeAgo } from "@/lib/utils";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Card, CardBody, CardHeader } from "../ui/card";
import { EmptyState, ErrorState, Notice } from "../ui/states";
import { LoadingBlock, Spinner } from "../ui/spinner";
import { CopyButton, Field, PageHeader } from "../ui/misc";
import { DiagnosisView } from "../forge/panels";

interface TxView {
  network: { id: string; name: string; chainId: string; webUrl?: string };
  hash: { base64: string; hex: string };
  height: string;
  index: number;
  timestamp?: string;
  execution: {
    success: boolean; gasWanted: number; gasUsed: number; errorType?: string; errorMessage?: string; vmPanic?: string;
    frames: { func: string; pkgPath: string; file: string; line: number; raw: string }[];
    failedMessageIndex?: number; events: unknown[]; returnData?: string; log: string;
    reference?: { title: string; meaning: string; typicalFix: string };
  };
  decoded: { messages: Record<string, unknown>[]; fee?: { gasWanted: string; gasFee: string }; memo?: string; signers: number } | { error: string };
  source?: { pkgPath: string; file: string; line: number; startLine: number; lines: string[] };
}

export function DebuggerView() {
  const router = useRouter();
  const params = useSearchParams();
  const { network, setNetwork, health } = useWorkspace();
  const urlHash = params.get("hash") ?? "";
  const urlNet = params.get("network");
  const [input, setInput] = React.useState(urlHash);
  const [state, setState] = React.useState<{ s: "idle" } | { s: "loading" } | { s: "ok"; tx: TxView } | { s: "error"; msg: string; notFound?: boolean }>({ s: "idle" });
  const [ai, setAi] = React.useState<{ s: "idle" } | { s: "loading" } | { s: "ok"; d: { explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string } } | { s: "error"; msg: string }>({ s: "idle" });

  React.useEffect(() => {
    if (urlNet && isNetworkId(urlNet) && urlNet !== network.id) setNetwork(urlNet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlNet]);
  React.useEffect(() => setInput(urlHash), [urlHash]);

  const netForLookup = urlNet && isNetworkId(urlNet) ? urlNet : network.id;
  React.useEffect(() => {
    if (!urlHash) return setState({ s: "idle" });
    let alive = true;
    setState({ s: "loading" });
    setAi({ s: "idle" });
    api.tx<TxView>(netForLookup, urlHash).then(
      (tx) => alive && setState({ s: "ok", tx }),
      (e: ApiError) => alive && setState({ s: "error", msg: e.message, notFound: e.status === 404 }),
    );
    return () => {
      alive = false;
    };
  }, [urlHash, netForLookup]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const h = input.trim();
    if (!h) return;
    router.push(`/debugger?network=${network.id}&hash=${encodeURIComponent(h)}`);
  };

  const explain = async (tx: TxView) => {
    setAi({ s: "loading" });
    try {
      const facts = {
        status: tx.execution.success ? "success" : "failed",
        height: tx.height,
        gasWanted: tx.execution.gasWanted,
        gasUsed: tx.execution.gasUsed,
        errorType: tx.execution.errorType,
        errorMessage: tx.execution.errorMessage,
        vmPanic: tx.execution.vmPanic,
        frames: tx.execution.frames.map((f) => f.raw),
        messages: "error" in tx.decoded ? tx.decoded.error : tx.decoded.messages,
        log: tx.execution.log.slice(0, 6000),
      };
      const ctx = `Transaction facts (from the node):\n${JSON.stringify(facts, null, 2)}${tx.source ? `\n\nSource around the failing line (${tx.source.pkgPath}/${tx.source.file}, line ${tx.source.line} marked >>):\n${tx.source.lines.map((l, i) => `${tx.source!.startLine + i === tx.source!.line ? ">>" : "  "} ${tx.source!.startLine + i}| ${l}`).join("\n")}` : ""}`;
      const res = await api.ai({ task: "tx_explain", context: ctx });
      if (res.kind === "diagnosis") setAi({ s: "ok", d: res });
      else setAi({ s: "error", msg: "Unexpected response" });
    } catch (e) {
      setAi({ s: "error", msg: (e as Error).message });
    }
  };

  return (
    <div>
      <PageHeader icon={<Bug />} title="Transaction Debugger" description="Look up a transaction and see exactly what happened: status, gas, messages, events, errors and the failing Gno line." />
      <div className="space-y-4 p-6">
        <form onSubmit={submit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-subtle" />
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Transaction hash (base64 from gnokey/Adena, or 64-char hex)" className="h-9 pl-8 font-mono text-[12.5px]" aria-label="Transaction hash" />
          </div>
          <Button type="submit" variant="primary" size="lg">Look up on {network.name}</Button>
        </form>

        {state.s === "idle" && (
          <Card>
            <EmptyState icon={<Bug />} title="Paste a transaction hash" description={<>GnoStudio queries the <span className="font-mono">tx</span> endpoint of {network.name}&apos;s RPC directly. Hashes from your deployments are linked from the Deployments page.</>} />
          </Card>
        )}
        {state.s === "loading" && <Card><LoadingBlock label="Querying the node…" /></Card>}
        {state.s === "error" && (
          state.notFound ? <Card><EmptyState icon={<Search />} title="Transaction not found" description={state.msg} /></Card> : <ErrorState title="Lookup failed" message={state.msg} />
        )}
        {state.s === "ok" && <TxDetails tx={state.tx} aiConfigured={Boolean(health?.ai.configured)} ai={ai} onExplain={() => explain(state.tx)} />}
      </div>
    </div>
  );
}

function TxDetails({ tx, aiConfigured, ai, onExplain }: {
  tx: TxView; aiConfigured: boolean;
  ai: { s: "idle" } | { s: "loading" } | { s: "ok"; d: { explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string } } | { s: "error"; msg: string };
  onExplain: () => void;
}) {
  const e = tx.execution;
  const pct = e.gasWanted ? Math.min(100, (e.gasUsed / e.gasWanted) * 100) : 0;
  const decoded = "error" in tx.decoded ? null : tx.decoded;
  return (
    <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader
            icon={e.success ? <CheckCircle2 className="text-accent" /> : <XCircle className="text-danger" />}
            title={<span className="flex items-center gap-2">Confirmed facts {e.success ? <Badge tone="success">success</Badge> : <Badge tone="danger">failed</Badge>}</span>}
            description={`Read from ${tx.network.name} (${tx.network.chainId}) RPC`}
          />
          <CardBody className="py-2">
            <Field label="Hash (base64)" mono><span className="inline-flex items-center gap-1">{tx.hash.base64}<CopyButton text={tx.hash.base64} /></span></Field>
            <Field label="Hash (hex)" mono><span className="inline-flex items-center gap-1">{tx.hash.hex}<CopyButton text={tx.hash.hex} /></span></Field>
            <Field label="Block height" mono>#{formatNumber(tx.height)} <span className="text-subtle">(index {tx.index})</span></Field>
            <Field label="Timestamp">{tx.timestamp ? <>{new Date(tx.timestamp).toLocaleString()} <span className="text-subtle">· {timeAgo(tx.timestamp)}</span></> : <span className="text-subtle">unavailable</span>}</Field>
            <Field label="Gas used / wanted" mono>
              {formatNumber(e.gasUsed)} / {formatNumber(e.gasWanted)} <span className="text-subtle">({pct.toFixed(1)}%)</span>
              <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded bg-elevated"><div className={cn("h-full", pct >= 99 ? "bg-danger" : "bg-accent")} style={{ width: `${pct}%` }} /></div>
            </Field>
            {decoded?.fee && <Field label="Fee" mono>{decoded.fee.gasFee}</Field>}
            {decoded?.memo && <Field label="Memo">{decoded.memo}</Field>}
            {decoded && <Field label="Signatures">{decoded.signers}</Field>}
            {e.returnData && e.returnData.trim() && <Field label="Return value" mono>{e.returnData.trim()}</Field>}
          </CardBody>
        </Card>

        {!e.success && (
          <Card className="border-danger/30">
            <CardHeader icon={<AlertOctagon className="text-danger" />} title="Error (confirmed)" description="Exact error returned by the chain" />
            <CardBody className="space-y-3 py-3">
              <Field label="Error type" mono>{e.errorType ?? "—"}</Field>
              <Field label="Message"><span className="text-danger">{e.errorMessage ?? "—"}</span></Field>
              {e.vmPanic && <Field label="VM panic" mono>{e.vmPanic}</Field>}
              {e.failedMessageIndex !== undefined && <Field label="Failed message">#{e.failedMessageIndex}</Field>}
              {e.frames.length > 0 && (
                <div>
                  <div className="mb-1 text-xs text-muted">Gno stack</div>
                  {e.frames.map((f, i) => (
                    <div key={i} className="font-mono text-[11.5px]"><span className="text-fg">{f.func}</span> <span className="text-subtle">at</span> <Link className="text-accent hover:underline" href={`/lens?network=${tx.network.id}&path=${encodeURIComponent(f.pkgPath)}`}>{f.pkgPath}/{f.file}:{f.line}</Link></div>
                  ))}
                </div>
              )}
              {tx.source && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-muted"><FileWarning className="size-3.5" />Failing line (source read from chain)</div>
                  <pre className="overflow-x-auto rounded border border-border bg-[#0b0b0e] py-1.5 font-mono text-[12px] leading-[18px]">
                    {tx.source.lines.map((l, i) => {
                      const n = tx.source!.startLine + i;
                      return (
                        <div key={n} className={cn("px-2", n === tx.source!.line && "bg-danger/15")}>
                          <span className="mr-3 inline-block w-8 select-none text-right text-subtle">{n}</span>
                          {l.replace(/\t/g, "    ")}
                        </div>
                      );
                    })}
                  </pre>
                </div>
              )}
              {e.reference && (
                <Notice tone="info">
                  <div className="font-medium">{e.reference.title} <span className="font-normal text-subtle">· reference for {e.errorType}</span></div>
                  <div className="mt-0.5 text-muted">{e.reference.meaning}</div>
                  <div className="mt-0.5 text-muted">Typical fix: {e.reference.typicalFix}</div>
                </Notice>
              )}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader icon={<ListTree />} title={`Messages (${decoded?.messages.length ?? 0})`} description="Decoded from the transaction bytes" />
          <CardBody className="space-y-2 py-3">
            {!decoded ? <ErrorState title="Could not decode" message={(tx.decoded as { error: string }).error} /> : decoded.messages.map((m, i) => (
              <div key={i} className={cn("rounded border p-2.5", e.failedMessageIndex === i ? "border-danger/40" : "border-border")}>
                <div className="mb-1 flex items-center gap-2 text-xs"><Badge tone="outline" className="font-mono">{String(m["@type"])}</Badge>{e.failedMessageIndex === i && <Badge tone="danger">failed here</Badge>}</div>
                <MessageFields m={m} networkId={tx.network.id} />
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader
            icon={<Bot />}
            title="AI explanation"
            description="Probable causes and suggested fixes. Not confirmed facts."
            actions={aiConfigured && <Button size="sm" variant="secondary" onClick={onExplain} disabled={ai.s === "loading"}>{ai.s === "loading" ? <Spinner /> : <Bot />}{ai.s === "ok" ? "Explain again" : "Explain"}</Button>}
          />
          <CardBody>
            {!aiConfigured ? <p className="text-xs text-muted">AI is not configured on this server (GROQ_API_KEY).</p>
              : ai.s === "idle" ? <p className="text-xs text-muted">Ask the assistant to interpret the confirmed facts on the left. It receives the error, stack frames, decoded messages and failing source.</p>
              : ai.s === "loading" ? <LoadingBlock label="Analyzing…" className="px-0" />
              : ai.s === "error" ? <ErrorState title="AI request failed" message={ai.msg} />
              : <DiagnosisView d={ai.d} />}
          </CardBody>
        </Card>

        {e.events.length > 0 && (
          <Card>
            <CardHeader icon={<ScrollText />} title={`Events (${e.events.length})`} />
            <CardBody className="space-y-2 py-3">
              {e.events.map((ev, i) => {
                const evt = ev as { type?: string; pkg_path?: string; attrs?: { key: string; value: string }[] };
                return (
                  <div key={i} className="rounded border border-border p-2 text-xs">
                    <div className="flex items-center gap-2"><span className="font-mono font-medium">{evt.type ?? "event"}</span>{evt.pkg_path && <span className="font-mono text-[11px] text-subtle">{evt.pkg_path}</span>}</div>
                    {evt.attrs?.map((a, j) => <div key={j} className="mt-0.5 font-mono text-[11px]"><span className="text-muted">{a.key}</span> = {a.value}</div>)}
                  </div>
                );
              })}
            </CardBody>
          </Card>
        )}

        <Card>
          <details>
            <summary className="cursor-pointer px-4 py-3 text-xs font-medium">Raw execution log</summary>
            <pre className="max-h-96 overflow-auto border-t border-border bg-[#0b0b0e] p-3 font-mono text-[11px] whitespace-pre-wrap">{e.log || "(empty)"}</pre>
          </details>
        </Card>
        {tx.network.webUrl && (
          <p className="text-[11px] text-subtle">Node-local Go file paths are removed from the log. <a className="inline-flex items-center gap-0.5 text-accent" href={tx.network.webUrl} target="_blank" rel="noreferrer">gnoweb<ExternalLink className="size-3" /></a></p>
        )}
      </div>
    </div>
  );
}

function MessageFields({ m, networkId }: { m: Record<string, unknown>; networkId: string }) {
  const entries = Object.entries(m).filter(([k]) => k !== "@type");
  return (
    <div>
      {entries.map(([k, v]) => {
        if (k === "package" && v && typeof v === "object") {
          const pkg = v as { name?: string; path?: string; files?: { name: string }[] };
          return (
            <Field key={k} label="package" mono>
              {pkg.path && <Link className="text-accent hover:underline" href={`/lens?network=${networkId}&path=${encodeURIComponent(pkg.path)}`}>{pkg.path}</Link>}
              {pkg.files && <div className="text-subtle">{pkg.files.length} files: {pkg.files.map((f) => f.name).join(", ")}</div>}
            </Field>
          );
        }
        const val = typeof v === "string" ? v : JSON.stringify(v);
        return (
          <Field key={k} label={k} mono>
            {k === "pkg_path" && typeof v === "string" ? <Link className="text-accent hover:underline" href={`/lens?network=${networkId}&path=${encodeURIComponent(v)}`}>{v}</Link> : val === "" ? <span className="text-subtle">(empty)</span> : val}
          </Field>
        );
      })}
    </div>
  );
}
