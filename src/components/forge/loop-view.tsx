"use client";
import * as React from "react";
import { Download, Play, RefreshCw, Rocket, Sparkles, Workflow } from "lucide-react";
import type { DevReport } from "@/lib/types";
import { Button } from "../ui/button";
import { EmptyState, Notice } from "../ui/states";
import { StepIcon } from "./panels";
import { reportMarkdown } from "@/lib/forge/report";
import { cn, timeAgo } from "@/lib/utils";

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LoopView({
  report, busy, aiConfigured, onRun, onFix, onRetest, onDeploy, onVerify,
}: {
  report: DevReport | null;
  busy: string | null;
  aiConfigured: boolean;
  onRun: () => void;
  onFix: () => void;
  onRetest: () => void;
  onDeploy: () => void;
  onVerify: () => void;
}) {
  if (!report) {
    return (
      <EmptyState
        icon={<Workflow />}
        title="Run the development loop"
        description="Validate → Format → Compile → Test → Security → Inspect, then optionally Fix with AI (you review every change) → Retest → Deploy → Verify. The report contains only real results."
        action={<Button variant="primary" onClick={onRun} disabled={Boolean(busy)}><Play />Run loop</Button>}
      />
    );
  }
  const step = (id: string) => report.steps.find((s) => s.id === id)!;
  const inspectFailed = step("inspect").status === "failure";
  const fixable = inspectFailed && (report.lint?.status === "failure" || report.test?.status === "failure" || (report.validation ?? []).some((d) => d.severity === "error"));
  const testsOk = (report.retest ?? report.test)?.status === "success" && (report.retestLint ?? report.lint)?.status === "success";
  const slug = report.projectName.replace(/[^\w-]+/g, "_");

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
        <Button size="sm" variant="secondary" onClick={onRun} disabled={Boolean(busy)}><RefreshCw />Run again</Button>
        <Button size="sm" variant="secondary" onClick={onFix} disabled={Boolean(busy) || !fixable || !aiConfigured} title={!aiConfigured ? "AI is not configured" : !fixable ? "Nothing to fix" : "Ask AI for a fix (you review the diff)"}><Sparkles />Fix with AI</Button>
        <Button size="sm" variant="secondary" onClick={onRetest} disabled={Boolean(busy) || !report.lint}><RefreshCw />Retest</Button>
        <Button size="sm" variant={testsOk ? "primary" : "secondary"} onClick={onDeploy} disabled={Boolean(busy)}><Rocket />Deploy…</Button>
        {report.deployment && <Button size="sm" variant="secondary" onClick={onVerify} disabled={Boolean(busy)}>Verify</Button>}
        <span className="ml-auto text-[11px] text-subtle">Report {timeAgo(report.createdAt)}</span>
        <Button size="sm" variant="ghost" onClick={() => download(`${slug}-report.md`, reportMarkdown(report), "text/markdown")}><Download />Markdown</Button>
        <Button size="sm" variant="ghost" onClick={() => download(`${slug}-report.json`, JSON.stringify(report, null, 2), "application/json")}><Download />JSON</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ol className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-5">
          {report.steps.map((s, i) => (
            <li key={s.id} className={cn("flex items-start gap-2 bg-surface px-3 py-2.5", s.status === "running" && "bg-info-muted/20")}>
              <StepIcon status={s.status} />
              <div className="min-w-0">
                <div className="text-xs font-medium"><span className="mr-1 text-subtle">{i + 1}.</span>{s.label}</div>
                <div className="mt-0.5 break-words text-[11px] text-muted">{s.summary ?? (s.status === "pending" ? "Not run yet" : "")}</div>
              </div>
            </li>
          ))}
        </ol>
        {report.retestComparison && (
          <div className="border-t border-border p-3 text-xs">
            <div className="mb-1.5 font-medium">Retest comparison</div>
            <div className="grid gap-1 sm:grid-cols-2">
              <div><span className="text-accent">Fixed:</span> {report.retestComparison.fixed.join(", ") || "none"}</div>
              <div><span className="text-danger">Still failing:</span> {report.retestComparison.stillFailing.join(", ") || "none"}</div>
              <div><span className="text-warning">Newly failing:</span> {report.retestComparison.newlyFailing.join(", ") || "none"}</div>
              <div><span className="text-muted">Still passing:</span> {report.retestComparison.stillPassing}</div>
              {report.retestComparison.compileBefore && <div><span className="text-muted">Compile:</span> {report.retestComparison.compileBefore} → {report.retestComparison.compileAfter}</div>}
            </div>
          </div>
        )}
        {report.fixesApplied && report.fixesApplied.length > 0 && (
          <div className="border-t border-border p-3 text-xs">
            <div className="mb-1 font-medium">Fixes applied</div>
            {report.fixesApplied.map((f, i) => <div key={i} className="text-muted">{f.source}: {f.summary || "(no summary)"} — {f.files.join(", ")}</div>)}
          </div>
        )}
        {report.verification && (
          <div className="border-t border-border p-3 text-xs">
            <div className="mb-1 font-medium">Verification</div>
            <div className="text-muted">
              Status <span className="font-mono text-fg">{report.verification.meta?.status ?? "unknown"}</span>
              {report.verification.files && <> · {report.verification.files.length} files on chain</>}
              {report.verification.missingFiles?.length ? <span className="text-danger"> · missing: {report.verification.missingFiles.join(", ")}</span> : null}
              {report.verification.renderOk !== undefined && <> · Render {report.verification.renderOk ? "OK" : `failed: ${report.verification.renderError}`}</>}
            </div>
          </div>
        )}
        <Notice tone="info" className="m-3">Security results are heuristic static checks (and AI suggestions when requested), not an audit.</Notice>
      </div>
    </div>
  );
}
