"use client";
import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info, MinusCircle, ShieldAlert, Sparkles, XCircle } from "lucide-react";
import type { Diagnostic, ExecResult, SecurityFinding, TestCase } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { EmptyState, Notice } from "../ui/states";
import { ExecStatusBadge, SeverityBadge } from "../status";
import { Spinner } from "../ui/spinner";
import { Markdown } from "../ui/misc";

export function ProblemsList({ diagnostics, onOpen, onExplain, explaining }: { diagnostics: Diagnostic[]; onOpen: (file: string, line: number, col?: number) => void; onExplain?: () => void; explaining?: boolean }) {
  if (!diagnostics.length) return <EmptyState icon={<CheckCircle2 />} title="No problems" description="Run Validate, Compile or Test to check the package. Problems come only from the validator and the gno toolchain." />;
  return (
    <div>
      {onExplain && (
        <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
          <span className="text-[11px] text-muted">{diagnostics.length} problem(s)</span>
          <Button size="sm" variant="ghost" onClick={onExplain} disabled={explaining}>
            {explaining ? <Spinner /> : <Sparkles />} Explain with AI
          </Button>
        </div>
      )}
      {diagnostics.map((d, i) => (
        <button
          key={i}
          className="flex w-full items-start gap-2 px-3 py-1 text-left text-xs hover:bg-hover/60 cursor-pointer"
          onClick={() => onOpen(d.file, d.line, d.column)}
        >
          {d.severity === "error" ? <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" /> : d.severity === "warning" ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" /> : <Info className="mt-0.5 size-3.5 shrink-0 text-info" />}
          <span className="min-w-0 flex-1 break-words">{d.message}</span>
          {d.code && <span className="shrink-0 font-mono text-[10px] text-subtle">{d.code}</span>}
          <span className="shrink-0 font-mono text-[11px] text-muted">{d.file}:{d.line}{d.column ? `:${d.column}` : ""}</span>
          <Badge tone="outline" className="shrink-0">{d.source}</Badge>
        </button>
      ))}
    </div>
  );
}

export function OutputView({ runs, running }: { runs: ExecResult[]; running?: string | null }) {
  if (!runs.length && !running) return <EmptyState title="No output yet" description="Toolchain output appears here: the exact command, exit code and raw stdout/stderr." />;
  return (
    <div className="divide-y divide-border">
      {running && (
        <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted"><Spinner /> Running <span className="font-mono">gno {running}</span>…</div>
      )}
      {runs.map((r, i) => (
        <div key={i} className="px-3 py-2">
          <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-fg">$ {r.command}</span>
            <ExecStatusBadge status={r.status} action={r.action} />
            <span className="text-subtle">exit {r.exitCode ?? "—"} · {r.durationMs} ms · {r.toolchain?.mode}{r.toolchain?.version ? ` · ${r.toolchain.version}` : ""}</span>
          </div>
          {r.message && <Notice tone={r.status === "success" ? "info" : "warning"} className="mb-1.5">{r.message}</Notice>}
          {(r.stdout || r.stderr) ? (
            <pre className="max-h-72 overflow-auto rounded border border-border bg-[#0b0b0e] p-2 font-mono text-[11.5px] leading-relaxed text-fg/90 whitespace-pre-wrap">
              {r.stdout}
              {r.stderr && <span className="text-danger/90">{r.stdout ? "\n" : ""}{r.stderr}</span>}
            </pre>
          ) : (
            <div className="text-[11px] text-subtle">(no output)</div>
          )}
        </div>
      ))}
    </div>
  );
}

export function TestsView({ result, onOpenTest }: { result?: ExecResult; onOpenTest?: (name: string) => void }) {
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  if (!result) return <EmptyState title="Tests have not run" description="Click Test to run gno test -v on the package. Results are parsed from the real output." />;
  const tests: TestCase[] = result.tests ?? [];
  const pass = tests.filter((t) => t.status === "pass").length;
  const fail = tests.filter((t) => t.status === "fail").length;
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-border px-3 py-1.5 text-xs">
        <ExecStatusBadge status={result.status} action="test" />
        <span className="text-accent">{pass} passed</span>
        <span className={fail ? "text-danger" : "text-muted"}>{fail} failed</span>
        <span className="text-subtle">{result.durationMs} ms</span>
      </div>
      {result.message && <Notice tone="warning" className="m-2">{result.message}</Notice>}
      {!tests.length && <div className="px-3 py-3 text-xs text-muted">No test results were reported. See the Output tab for the raw toolchain output.</div>}
      {tests.map((t) => (
        <div key={t.name} className="border-b border-border/50">
          <button
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-hover/50 cursor-pointer"
            onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(t.name)) n.delete(t.name); else n.add(t.name); return n; })}
          >
            {t.output ? (open.has(t.name) ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />) : <span className="w-3" />}
            {t.status === "pass" ? <CheckCircle2 className="size-3.5 text-accent" /> : t.status === "fail" ? <XCircle className="size-3.5 text-danger" /> : <MinusCircle className="size-3.5 text-muted" />}
            <span className="font-mono">{t.name}</span>
            {onOpenTest && <span className="text-[10px] text-subtle underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); onOpenTest(t.name); }}>open</span>}
            <span className="ml-auto font-mono text-[11px] text-subtle">{t.gas !== undefined ? `${t.gas.toLocaleString()} gas · ` : ""}{t.durationMs !== undefined ? `${t.durationMs} ms` : ""}</span>
          </button>
          {t.output && open.has(t.name) && <pre className="mx-3 mb-2 overflow-auto rounded border border-border bg-[#0b0b0e] p-2 font-mono text-[11px] whitespace-pre-wrap text-fg/90">{t.output}</pre>}
        </div>
      ))}
    </div>
  );
}

export function FindingCard({ f, onOpen }: { f: SecurityFinding; onOpen?: (file: string, line: number) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="border-b border-border/60">
      <button className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-hover/40 cursor-pointer" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="mt-0.5 size-3 shrink-0" /> : <ChevronRight className="mt-0.5 size-3 shrink-0" />}
        <SeverityBadge severity={f.severity} />
        <span className="min-w-0 flex-1">
          <span className="font-medium text-fg">{f.title}</span>
          <span className="ml-2 text-muted">{f.description}</span>
        </span>
        <Badge tone={f.source === "ai" ? "info" : "outline"} className="shrink-0">{f.source === "ai" ? "AI · unverified" : `static · ${f.ruleId}`}</Badge>
        <span
          className="shrink-0 font-mono text-[11px] text-muted hover:text-accent"
          onClick={(e) => { if (onOpen) { e.stopPropagation(); onOpen(f.file, f.line); } }}
        >
          {f.file}:{f.line}
        </span>
      </button>
      {open && (
        <div className="space-y-2 px-8 pb-3 text-xs">
          {f.snippet && <pre className="overflow-auto rounded border border-border bg-[#0b0b0e] px-2 py-1 font-mono text-[11.5px]">{f.line}  {f.snippet}</pre>}
          <div><div className="mb-0.5 font-medium text-muted">Why it matters</div><Markdown>{f.explanation}</Markdown></div>
          <div><div className="mb-0.5 font-medium text-muted">Remediation</div><Markdown>{f.remediation}</Markdown></div>
          {f.reference && <div className="text-[11px] text-subtle">Reference: {f.reference}</div>}
        </div>
      )}
    </div>
  );
}

export function FindingsList({ findings, onOpen, header }: { findings: SecurityFinding[]; onOpen?: (file: string, line: number) => void; header?: React.ReactNode }) {
  return (
    <div>
      {header}
      {!findings.length ? (
        <EmptyState icon={<ShieldAlert />} title="No findings" description="The static analyzer found no matches for its rules. This is not a security audit: review access control and coin handling yourself." />
      ) : (
        findings.map((f) => <FindingCard key={f.id} f={f} onOpen={onOpen} />)
      )}
    </div>
  );
}

export function DiagnosisView({ d }: { d: { explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string } }) {
  return (
    <div className="space-y-3 text-xs">
      <Notice tone="info" icon={<AlertCircle />}>AI analysis ({d.model}). These are probable explanations, not confirmed facts. Verify against the real output.</Notice>
      {d.explanation && <Markdown>{d.explanation}</Markdown>}
      {d.probableCauses.length > 0 && (
        <div>
          <div className="mb-1 font-medium text-muted">Probable causes</div>
          <ul className="list-disc space-y-0.5 pl-5">{d.probableCauses.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      )}
      {d.suggestedFixes.length > 0 && (
        <div>
          <div className="mb-1 font-medium text-muted">Suggested fixes</div>
          <ul className="list-disc space-y-0.5 pl-5">{d.suggestedFixes.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export function StepIcon({ status }: { status: string }) {
  switch (status) {
    case "success": return <CheckCircle2 className="size-4 text-accent" />;
    case "failure": return <XCircle className="size-4 text-danger" />;
    case "running": return <Spinner className="size-4 text-info" />;
    case "blocked": return <AlertTriangle className="size-4 text-warning" />;
    case "skipped": return <MinusCircle className="size-4 text-subtle" />;
    default: return <span className={cn("block size-4 rounded-full border border-border-strong")} />;
  }
}
