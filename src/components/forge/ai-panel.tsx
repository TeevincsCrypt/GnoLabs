"use client";
import * as React from "react";
import { BookText, Bot, FlaskConical, Lightbulb, MessageSquare, Send, Sparkles, Wand2, Workflow, X } from "lucide-react";
import { api } from "@/lib/client/api";
import type { AiTask } from "@/lib/ai/types";
import type { ProjectFile } from "@/lib/types";
import { useWorkspace } from "../providers/workspace";
import { useSettings } from "@/lib/store/settings";
import { Button } from "../ui/button";
import { Textarea } from "../ui/input";
import { EmptyState, ErrorState, Notice } from "../ui/states";
import { Markdown } from "../ui/misc";
import { Spinner } from "../ui/spinner";
import { DiagnosisView } from "./panels";
import type { Proposal } from "./review-dialog";

interface Entry {
  id: number;
  task: AiTask;
  prompt: string;
  status: "running" | "done" | "error";
  markdown?: string;
  diagnosis?: { explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string };
  proposal?: Proposal;
  error?: string;
}

const ACTIONS: { task: AiTask; label: string; icon: React.ElementType; needsPrompt?: boolean; hint: string }[] = [
  { task: "explain", label: "Explain", icon: Lightbulb, hint: "Explain the open file or the selection" },
  { task: "improve", label: "Improve", icon: Wand2, hint: "Suggest correctness, security and clarity improvements" },
  { task: "tests", label: "Write tests", icon: FlaskConical, hint: "Generate *_test.gno tests" },
  { task: "docs", label: "Write docs", icon: BookText, hint: "Generate README.md" },
  { task: "refactor", label: "Refactor", icon: Workflow, hint: "Refactor without changing behaviour" },
];

const TASK_LABEL: Partial<Record<AiTask, string>> = {
  explain: "Explain", improve: "Improve", tests: "Write tests", docs: "Write docs", refactor: "Refactor", generate: "Generate", chat: "Ask", fix: "Fix", explain_error: "Explain errors",
};

export interface AiPanelHandle {
  run: (task: AiTask, opts?: { prompt?: string; context?: string; title?: string }) => void;
}

export const AiPanel = React.forwardRef<AiPanelHandle, {
  files: ProjectFile[];
  pkgPath: string;
  activeFile?: string;
  getSelection: () => string;
  onProposal: (p: Proposal) => void;
  onClose: () => void;
}>(function AiPanel({ files, pkgPath, activeFile, getSelection, onProposal, onClose }, ref) {
  const { health } = useWorkspace();
  const settings = useSettings();
  const [entries, setEntries] = React.useState<Entry[]>([]);
  const [prompt, setPrompt] = React.useState("");
  const [mode, setMode] = React.useState<"chat" | "generate">("chat");
  const counter = React.useRef(0);
  const bottom = React.useRef<HTMLDivElement>(null);

  const configured = health?.ai.configured;

  const run = React.useCallback(
    async (task: AiTask, opts: { prompt?: string; context?: string; title?: string } = {}) => {
      const id = ++counter.current;
      const selection = ["explain", "improve", "refactor", "chat"].includes(task) ? getSelection() : "";
      const label = opts.title ?? `${TASK_LABEL[task] ?? task}${selection ? " (selection)" : activeFile && task === "explain" ? ` ${activeFile}` : ""}`;
      setEntries((e) => [...e, { id, task, prompt: opts.prompt ? `${label}: ${opts.prompt}` : label, status: "running" }]);
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 50);
      try {
        const res = await api.ai({ task, files, pkgPath, activeFile, selection: selection || undefined, prompt: opts.prompt, context: opts.context });
        setEntries((all) =>
          all.map((e) => {
            if (e.id !== id) return e;
            if (res.kind === "markdown") return { ...e, status: "done", markdown: res.markdown };
            if (res.kind === "diagnosis") return { ...e, status: "done", diagnosis: res };
            if (res.kind === "files") {
              const proposal: Proposal = {
                title: label, summary: res.summary, notes: res.notes, files: res.files, rejected: res.rejected, source: `AI · ${res.model}`,
              };
              if (res.files.length) onProposal(proposal);
              return { ...e, status: "done", proposal, markdown: res.files.length ? undefined : res.summary || "The model returned no file changes." };
            }
            return { ...e, status: "done", markdown: "Unexpected response." };
          }),
        );
      } catch (err) {
        setEntries((all) => all.map((e) => (e.id === id ? { ...e, status: "error", error: (err as Error).message } : e)));
      }
      setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 50);
    },
    [files, pkgPath, activeFile, getSelection, onProposal],
  );

  React.useImperativeHandle(ref, () => ({ run }), [run]);

  const submit = () => {
    const p = prompt.trim();
    if (!p) return;
    setPrompt("");
    void run(mode, { prompt: p });
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border pl-3 pr-1">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle"><Bot className="size-3.5" />AI Assistant</span>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close AI panel"><X /></Button>
      </div>
      {!settings.aiEnabled ? (
        <EmptyState title="AI assistant is turned off" description="Enable it in Settings." />
      ) : configured === false ? (
        <EmptyState
          icon={<Sparkles />}
          title="AI is not configured"
          description={<>Set <code className="font-mono">GROQ_API_KEY</code> on the server (see .env.example). The key stays server-side and is never sent to the browser.</>}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-1 border-b border-border p-2">
            {ACTIONS.map((a) => (
              <Button key={a.task} size="sm" variant="secondary" title={a.hint} onClick={() => run(a.task)} disabled={!files.length}>
                <a.icon />{a.label}
              </Button>
            ))}
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            {!entries.length && (
              <div className="space-y-2 text-xs text-muted">
                <p>Ask about your code, or generate a realm from a description. The assistant knows Gno’s crossing-function model, the chain/* stdlibs and the testing helpers.</p>
                <Notice tone="info">File changes are always shown as a diff for review. Nothing is written until you apply it, and every AI change is re-checked by the real toolchain.</Notice>
              </div>
            )}
            {entries.map((e) => (
              <div key={e.id} className="space-y-1.5">
                <div className="flex items-start gap-1.5 text-xs text-fg"><MessageSquare className="mt-0.5 size-3.5 shrink-0 text-subtle" /><span className="break-words">{e.prompt}</span></div>
                <div className="rounded-md border border-border bg-panel p-2.5">
                  {e.status === "running" && <div className="flex items-center gap-2 text-xs text-muted"><Spinner />Thinking…</div>}
                  {e.status === "error" && <ErrorState title="AI request failed" message={e.error} />}
                  {e.markdown && <Markdown>{e.markdown}</Markdown>}
                  {e.diagnosis && <DiagnosisView d={e.diagnosis} />}
                  {e.proposal && e.proposal.files.length > 0 && (
                    <div className="space-y-1.5 text-xs">
                      {e.proposal.summary && <p>{e.proposal.summary}</p>}
                      <div className="text-muted">{e.proposal.files.length} file(s) proposed: {e.proposal.files.map((f) => f.path).join(", ")}</div>
                      <Button size="sm" variant="primary" onClick={() => onProposal(e.proposal!)}>Review changes</Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottom} />
          </div>
          <div className="border-t border-border p-2">
            <div className="mb-1.5 flex gap-1">
              {(["chat", "generate"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`rounded px-2 py-0.5 text-[11px] cursor-pointer ${mode === m ? "bg-hover text-fg" : "text-muted hover:text-fg"}`}>
                  {m === "chat" ? "Ask" : "Generate code"}
                </button>
              ))}
            </div>
            <div className="relative">
              <Textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                placeholder={mode === "chat" ? "Ask about this package…  (Ctrl+Enter)" : "Describe what to build, e.g. “add a Withdraw function that only the admin can call”"}
                className="resize-none pr-10"
              />
              <Button size="icon" variant="primary" className="absolute bottom-2 right-2" onClick={submit} disabled={!prompt.trim()} aria-label="Send"><Send /></Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
});
