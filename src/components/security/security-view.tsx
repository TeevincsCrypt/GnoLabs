"use client";
import * as React from "react";
import { defineThemes, Editor } from "@/lib/client/monaco";
import { useSettings } from "@/lib/store/settings";
import { Bot, ListChecks, Play, ShieldCheck } from "lucide-react";
import { analyze, RULES } from "@/lib/analyzer";
import { api } from "@/lib/client/api";
import { listProjects } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import type { Project, ProjectFile, SecurityFinding, Severity } from "@/lib/types";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Card, CardBody, CardHeader } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input, Label } from "../ui/input";
import { Select } from "../ui/select";
import { EmptyState, ErrorState, Notice } from "../ui/states";
import { Spinner } from "../ui/spinner";
import { PageHeader } from "../ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { FindingCard } from "../forge/panels";
import { SeverityBadge } from "../status";
import { LoadingBlock } from "../ui/spinner";

const SAMPLE = `package vault

import "chain/runtime/unsafe"

var Owner = address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")

var balances = map[string]int{}

// Withdraw lets the owner withdraw. Look at how the caller is identified.
func Withdraw(cur realm, amount int) {
	caller := unsafe.OriginCaller()
	if caller != Owner {
		panic("not owner")
	}
	balances[caller.String()] -= amount
}

// Balances exposes the internal map. Look at what it returns.
func Balances() map[string]int {
	return balances
}
`;

const SEV: Severity[] = ["critical", "high", "medium", "low", "info"];

export function SecurityView() {
  const { health } = useWorkspace();
  const { editorTheme } = useSettings();
  const projects = useStored(listProjects, ["projects"], [] as Project[]);
  const [source, setSource] = React.useState<"paste" | "project">("paste");
  const [code, setCode] = React.useState(SAMPLE);
  const [fileName, setFileName] = React.useState("contract.gno");
  const [projectId, setProjectId] = React.useState("");
  const [result, setResult] = React.useState<{ findings: SecurityFinding[]; files: number; rules: number; ms: number; target: string } | null>(null);
  const [aiFindings, setAiFindings] = React.useState<SecurityFinding[]>([]);
  const [ai, setAi] = React.useState<{ s: "idle" | "loading" } | { s: "done"; discarded: number; model?: string } | { s: "error"; msg: string }>({ s: "idle" });
  const [filter, setFilter] = React.useState<Severity | "all">("all");

  React.useEffect(() => {
    if (!projectId && projects.data.length) setProjectId(projects.data[0].id);
  }, [projects.data, projectId]);

  const target = (): { files: ProjectFile[]; pkgPath?: string; label: string } | null => {
    if (source === "paste") {
      const name = /^[\w-]+\.gno$/.test(fileName) ? fileName : "contract.gno";
      return { files: [{ path: name, content: code }], label: name };
    }
    const p = projects.data.find((x) => x.id === projectId);
    return p ? { files: p.files, pkgPath: p.pkgPath, label: p.name } : null;
  };

  const run = () => {
    const t = target();
    if (!t) return;
    const r = analyze(t.files, t.pkgPath);
    setResult({ findings: r.findings, files: r.filesAnalyzed.length, rules: r.rulesRun.length, ms: r.durationMs, target: t.label });
    setAiFindings([]);
    setAi({ s: "idle" });
  };

  const runAi = async () => {
    const t = target();
    if (!t || !result) return;
    setAi({ s: "loading" });
    try {
      const res = await api.ai({
        task: "security",
        files: t.files.filter((f) => f.path.endsWith(".gno") && !f.path.endsWith("_test.gno")),
        pkgPath: t.pkgPath,
        context: result.findings.length ? "Static findings already reported:\n" + result.findings.map((f) => `${f.ruleId} ${f.file}:${f.line} ${f.title}`).join("\n") : "No static findings.",
      });
      if (res.kind === "findings") {
        setAiFindings(res.findings);
        setAi({ s: "done", discarded: res.discarded, model: res.model });
      } else setAi({ s: "error", msg: "Unexpected response" });
    } catch (e) {
      setAi({ s: "error", msg: (e as Error).message });
    }
  };

  const all = [...(result?.findings ?? []), ...aiFindings];
  const shown = filter === "all" ? all : all.filter((f) => f.severity === filter);
  const counts = Object.fromEntries(SEV.map((s) => [s, all.filter((f) => f.severity === s).length])) as Record<Severity, number>;

  return (
    <div>
      <PageHeader icon={<ShieldCheck />} title="Security Analyzer" description="Static checks for common Gno realm vulnerabilities, with an optional AI review. A review aid, not a formal audit." />
      <div className="grid gap-4 p-6 xl:grid-cols-[1fr_1.1fr]">
        <Card className="flex flex-col">
          <Tabs value={source} onValueChange={(v) => setSource(v as "paste" | "project")}>
            <TabsList>
              <TabsTrigger value="paste">Paste code</TabsTrigger>
              <TabsTrigger value="project">Project</TabsTrigger>
            </TabsList>
            <TabsContent value="paste" className="space-y-2 p-3">
              <div className="flex items-center gap-2">
                <Label htmlFor="fname" className="shrink-0">File name</Label>
                <Input id="fname" value={fileName} onChange={(e) => setFileName(e.target.value)} className="h-7 max-w-52 font-mono text-xs" />
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setCode(SAMPLE)}>Load vulnerable sample</Button>
              </div>
              <div className="h-[460px] overflow-hidden rounded-md border border-border">
                <Editor
                  value={code}
                  onChange={(v) => setCode(v ?? "")}
                  language="go"
                  theme={editorTheme}
                  beforeMount={defineThemes}
                  path="file:///security/paste.gno"
                  loading={<LoadingBlock label="Loading editor…" />}
                  options={{ minimap: { enabled: false }, fontSize: 12.5, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4, insertSpaces: false }}
                />
              </div>
            </TabsContent>
            <TabsContent value="project" className="space-y-3 p-3">
              {projects.loading ? <LoadingBlock /> : !projects.data.length ? (
                <EmptyState title="No projects" description="Create a project in GnoForge, or paste code instead." />
              ) : (
                <>
                  <Select value={projectId} onValueChange={setProjectId} options={projects.data.map((p) => ({ value: p.id, label: `${p.name} — ${p.pkgPath}` }))} className="w-full" />
                  <p className="text-xs text-muted">Analyzes the saved files of the project ({projects.data.find((p) => p.id === projectId)?.files.filter((f) => f.path.endsWith(".gno")).length ?? 0} .gno files). Test files get reduced severity for test-only patterns.</p>
                </>
              )}
            </TabsContent>
          </Tabs>
          <div className="mt-auto flex items-center gap-2 border-t border-border p-3">
            <Button variant="primary" onClick={run} disabled={source === "project" && !projectId}><Play />Analyze</Button>
            {health?.ai.configured && <Button variant="secondary" onClick={runAi} disabled={!result || ai.s === "loading"}>{ai.s === "loading" ? <Spinner /> : <Bot />}AI review</Button>}
            {!health?.ai.configured && health && <span className="text-[11px] text-subtle">AI review needs GROQ_API_KEY on the server.</span>}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Findings"
              description={result ? `${result.target} · ${result.files} file(s) · ${result.rules} rules · ${result.ms} ms` : "Run the analyzer to see findings"}
              actions={result && (
                <div className="flex flex-wrap gap-1">
                  <button onClick={() => setFilter("all")} className={`rounded px-1.5 py-0.5 text-[11px] cursor-pointer ${filter === "all" ? "bg-hover text-fg" : "text-muted"}`}>All {all.length}</button>
                  {SEV.map((s) => counts[s] > 0 && (
                    <button key={s} onClick={() => setFilter(s)} className={`rounded px-1 py-0.5 cursor-pointer ${filter === s ? "bg-hover" : ""}`}><SeverityBadge severity={s} /> <span className="text-[11px] text-muted">{counts[s]}</span></button>
                  ))}
                </div>
              )}
            />
            {ai.s === "error" && <ErrorState className="m-3" title="AI review failed" message={ai.msg} />}
            {ai.s === "done" && (
              <Notice tone="info" className="m-3">AI review by {ai.model}: {aiFindings.length} additional finding(s){ai.discarded ? `; ${ai.discarded} discarded for pointing at lines that do not exist` : ""}. AI findings are unverified suggestions.</Notice>
            )}
            {!result ? (
              <EmptyState icon={<ShieldCheck />} title="No analysis yet" description="Paste Gno code or pick a project, then click Analyze." />
            ) : shown.length === 0 ? (
              <EmptyState icon={<ShieldCheck />} title="No findings" description="None of the rules matched. That does not prove the code is safe: review access control, coin flows and input validation." />
            ) : (
              <div>{shown.map((f) => <FindingCard key={f.id} f={f} />)}</div>
            )}
          </Card>

          <Card>
            <details>
              <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-xs font-medium"><ListChecks className="size-4 text-muted" />Rule catalog ({RULES.length} static rules)</summary>
              <div className="divide-y divide-border border-t border-border">
                {RULES.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-2 text-xs">
                    <span className="w-12 font-mono text-subtle">{r.id}</span>
                    <SeverityBadge severity={r.severity} />
                    <span className="flex-1">{r.title}</span>
                    <span className="text-[11px] text-subtle">{r.reference}</span>
                  </div>
                ))}
              </div>
            </details>
            <CardBody className="border-t border-border text-[11px] text-subtle">
              Static rules are deterministic pattern checks over the parsed source, derived from the Gno security guide (gnolang/gno docs/resources/gno-security-guide.md). They can miss issues and can flag safe code. <Badge tone="outline">static</Badge> findings come from these rules; <Badge tone="info">AI · unverified</Badge> findings come from the language model.
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
