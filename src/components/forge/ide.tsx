"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { strToU8, zipSync } from "fflate";
import {
  Bot, ChevronLeft, CircleCheck, Download, FlaskConical, History, Loader2, MoreHorizontal, Pencil, Play, Rocket, Save, ShieldCheck, Trash2, Wand2, Workflow, X,
} from "lucide-react";
import { api } from "@/lib/client/api";
import { analyze } from "@/lib/analyzer";
import { validateProject } from "@/lib/gno/validate";
import { readModulePath } from "@/lib/exec/package-files";
import { buildRecord, checkNewPath } from "@/lib/forge/projects";
import { compareTests, failureContext, initialSteps, runChecks } from "@/lib/forge/pipeline";
import { verifyDeployment } from "@/lib/forge/verify";
import { deploymentFiles } from "@/lib/forge/deploy";
import { addBuild, addSnapshot, deleteProject, getProject, listSnapshots, saveProject, saveReport, uid } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import type { DevReport, Diagnostic, ExecAction, ExecResult, PipelineStep, Project, ProjectFile, SecurityFinding } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input, Label } from "../ui/input";
import { ConfirmDialog, Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "../ui/dropdown";
import { EmptyState, Notice } from "../ui/states";
import { LoadingBlock, Spinner } from "../ui/spinner";
import { Tip } from "../ui/tooltip";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";
import { CodeEditor, type CodeEditorHandle } from "./code-editor";
import { FileTree } from "./file-tree";
import { DiagnosisView, FindingsList, OutputView, ProblemsList, TestsView } from "./panels";
import { AiPanel, type AiPanelHandle } from "./ai-panel";
import { ReviewDialog, type Proposal } from "./review-dialog";
import { LoopView } from "./loop-view";
import { DeployDialog } from "./deploy-dialog";

type BottomTab = "problems" | "output" | "tests" | "security" | "loop";

export function ForgeIde({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { health } = useWorkspace();
  const [loaded, setLoaded] = React.useState<"loading" | "missing" | "ok">("loading");
  const [project, setProject] = React.useState<Project | null>(null);
  const [files, setFiles] = React.useState<ProjectFile[]>([]);
  const [saved, setSaved] = React.useState<Map<string, string>>(new Map());
  const [tabs, setTabs] = React.useState<string[]>([]);
  const [active, setActive] = React.useState<string | undefined>();
  const [runs, setRuns] = React.useState<ExecResult[]>([]);
  const [lastLint, setLastLint] = React.useState<ExecResult>();
  const [lastTest, setLastTest] = React.useState<ExecResult>();
  const [validation, setValidation] = React.useState<Diagnostic[]>([]);
  const [findings, setFindings] = React.useState<SecurityFinding[] | null>(null);
  const [aiFindings, setAiFindings] = React.useState<SecurityFinding[]>([]);
  const [aiReview, setAiReview] = React.useState<"idle" | "running" | string>("idle");
  const [diagnosis, setDiagnosis] = React.useState<{ explanation: string; probableCauses: string[]; suggestedFixes: string[]; model: string } | null>(null);
  const [explaining, setExplaining] = React.useState(false);
  const [running, setRunning] = React.useState<string | null>(null);
  // A multi-step task (loop, retest) owns the busy state until it finishes,
  // so buttons stay disabled between its gno runs.
  const taskRef = React.useRef<string | null>(null);
  const [bottomTab, setBottomTab] = React.useState<BottomTab>("problems");
  const [bottomOpen, setBottomOpen] = React.useState(true);
  const [aiOpen, setAiOpen] = React.useState(false);
  const [proposal, setProposal] = React.useState<(Proposal & { kind?: "fix" | "fmt" | "ai" }) | null>(null);
  const [report, setReport] = React.useState<DevReport | null>(null);
  const [deployOpen, setDeployOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [pathDialog, setPathDialog] = React.useState<null | { mode: "file" | "folder" | "rename"; base: string; dir?: boolean; value: string }>(null);
  const [toDelete, setToDelete] = React.useState<null | { path: string; dir: boolean }>(null);
  const [deleteProjectOpen, setDeleteProjectOpen] = React.useState(false);
  const [renameProject, setRenameProject] = React.useState<string | null>(null);
  const editorRef = React.useRef<CodeEditorHandle>(null);
  const aiRef = React.useRef<AiPanelHandle>(null);
  const reportRef = React.useRef<DevReport | null>(null);
  // Async handlers read the latest report after awaiting.
  React.useEffect(() => {
    reportRef.current = report;
  }, [report]);

  // ---------- load ----------
  React.useEffect(() => {
    getProject(projectId).then((p) => {
      if (!p) return setLoaded("missing");
      setProject(p);
      setFiles(p.files);
      setSaved(new Map(p.files.map((f) => [f.path, f.content])));
      const first = p.files.find((f) => f.path.endsWith(".gno") && !f.path.endsWith("_test.gno")) ?? p.files[0];
      if (first) {
        setTabs([first.path]);
        setActive(first.path);
      }
      setLoaded("ok");
    });
  }, [projectId]);

  const dirty = React.useMemo(() => {
    const s = new Set<string>();
    for (const f of files) if (saved.get(f.path) !== f.content) s.add(f.path);
    for (const p of saved.keys()) if (!files.some((f) => f.path === p)) s.add(p);
    return s;
  }, [files, saved]);
  const isDirty = dirty.size > 0;

  React.useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (isDirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [isDirty]);

  const diagnostics = React.useMemo(() => {
    const all = [...validation, ...(lastLint?.diagnostics ?? []), ...(lastTest?.diagnostics ?? [])];
    const seen = new Set<string>();
    return all.filter((d) => {
      const k = `${d.file}:${d.line}:${d.message}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [validation, lastLint, lastTest]);
  const problemCounts = React.useMemo(() => {
    const m = new Map<string, number>();
    for (const d of diagnostics) if (d.severity === "error") m.set(d.file, (m.get(d.file) ?? 0) + 1);
    return m;
  }, [diagnostics]);

  // ---------- file ops ----------
  const updateFile = (path: string, content: string) => setFiles((fs) => fs.map((f) => (f.path === path ? { ...f, content } : f)));

  const persist = React.useCallback(
    async (nextFiles: ProjectFile[], label: string, extra: Partial<Project> = {}) => {
      if (!project) return;
      const p: Project = { ...project, ...extra, files: nextFiles, pkgPath: readModulePath(nextFiles) ?? project.pkgPath, updatedAt: Date.now() };
      await saveProject(p);
      await addSnapshot(p.id, label, nextFiles);
      setProject(p);
      setSaved(new Map(nextFiles.map((f) => [f.path, f.content])));
    },
    [project],
  );

  const save = React.useCallback(async () => {
    if (!project) return;
    await persist(files, "Saved");
    toast.success("Saved");
  }, [files, persist, project]);

  const openFile = (path: string, line?: number, col?: number) => {
    if (!files.some((f) => f.path === path)) return;
    setTabs((t) => (t.includes(path) ? t : [...t, path]));
    setActive(path);
    if (line) setTimeout(() => editorRef.current?.revealLine(line, col), 80);
  };

  const closeTab = (path: string) => {
    setTabs((t) => {
      const next = t.filter((x) => x !== path);
      if (active === path) setActive(next[next.length - 1]);
      return next;
    });
  };

  const applyPathDialog = () => {
    if (!pathDialog || !project) return;
    const v = pathDialog.value.trim().replace(/^\/+/, "");
    if (pathDialog.mode === "rename") {
      const parent = pathDialog.base.includes("/") ? pathDialog.base.slice(0, pathDialog.base.lastIndexOf("/") + 1) : "";
      const target = parent + v;
      if (pathDialog.dir) {
        const prefix = `${pathDialog.base}/`;
        const nextFiles = files.map((f) => (f.path.startsWith(prefix) ? { ...f, path: target + "/" + f.path.slice(prefix.length) } : f));
        const folders = project.folders.map((d) => (d === pathDialog.base || d.startsWith(prefix) ? target + d.slice(pathDialog.base.length) : d));
        setFiles(nextFiles);
        setTabs((t) => t.map((p) => (p.startsWith(prefix) ? target + "/" + p.slice(prefix.length) : p)));
        void persist(nextFiles, `Renamed folder ${pathDialog.base} → ${target}`, { folders });
      } else {
        const err = checkNewPath(target, files.map((f) => f.path));
        if (err) return toast.error(err);
        const nextFiles = files.map((f) => (f.path === pathDialog.base ? { ...f, path: target } : f));
        setFiles(nextFiles);
        setTabs((t) => t.map((p) => (p === pathDialog.base ? target : p)));
        if (active === pathDialog.base) setActive(target);
        void persist(nextFiles, `Renamed ${pathDialog.base} → ${target}`);
      }
    } else {
      const target = (pathDialog.base ? pathDialog.base + "/" : "") + v;
      if (pathDialog.mode === "folder") {
        if (!/^[\w.-]+(\/[\w.-]+)*$/.test(target)) return toast.error("Invalid folder name.");
        void persist(files, `Created folder ${target}`, { folders: [...new Set([...project.folders, target])] });
      } else {
        const err = checkNewPath(target, files.map((f) => f.path));
        if (err) return toast.error(err);
        const pkg = project.pkgPath.split("/").pop();
        const content = target.endsWith(".gno") ? `package ${pkg}\n` : "";
        const nextFiles = [...files, { path: target, content }];
        setFiles(nextFiles);
        void persist(nextFiles, `Created ${target}`);
        setTabs((t) => [...t, target]);
        setActive(target);
      }
    }
    setPathDialog(null);
  };

  const doDelete = () => {
    if (!toDelete || !project) return;
    const { path, dir } = toDelete;
    const prefix = `${path}/`;
    const nextFiles = files.filter((f) => (dir ? !f.path.startsWith(prefix) : f.path !== path));
    const folders = dir ? project.folders.filter((d) => d !== path && !d.startsWith(prefix)) : project.folders;
    setFiles(nextFiles);
    setTabs((t) => t.filter((p) => (dir ? !p.startsWith(prefix) : p !== path)));
    if (active && (dir ? active.startsWith(prefix) : active === path)) setActive(undefined);
    void persist(nextFiles, `Deleted ${path}`, { folders });
    setToDelete(null);
  };

  // ---------- toolchain ----------
  const exec = React.useCallback(
    async (action: ExecAction, fs: ProjectFile[] = files): Promise<ExecResult> => {
      if (!taskRef.current) setRunning(action);
      try {
        const r = await api.exec(action, fs);
        setRuns((rs) => [r, ...rs].slice(0, 20));
        if (project) void addBuild(buildRecord(project, r, uid("b_")));
        if (action === "lint") setLastLint(r);
        if (action === "test") setLastTest(r);
        return r;
      } catch (e) {
        const r: ExecResult = {
          action, status: "error", exitCode: null, durationMs: 0, command: `gno ${action}`, stdout: "", stderr: "", diagnostics: [],
          message: (e as Error).message,
        };
        setRuns((rs) => [r, ...rs].slice(0, 20));
        return r;
      } finally {
        if (!taskRef.current) setRunning(null);
      }
    },
    [files, project],
  );

  const runValidate = () => {
    const v = validateProject(files);
    setValidation(v);
    setBottomTab("problems");
    setBottomOpen(true);
    toast(v.some((d) => d.severity === "error") ? "Validation found errors" : "Validation passed");
  };

  const runCompile = async () => {
    setValidation(validateProject(files));
    setBottomOpen(true);
    setBottomTab("output");
    const r = await exec("lint");
    setBottomTab(r.status === "success" ? "output" : "problems");
  };

  const runTests = async () => {
    setBottomOpen(true);
    setBottomTab("tests");
    await exec("test");
  };

  const runFormat = async () => {
    const r = await exec("fmt");
    if (r.status !== "success") {
      setBottomOpen(true);
      setBottomTab("output");
      return toast.error(r.message ?? "gno fmt failed");
    }
    if (!r.formatted?.length) return toast.success("All files are already formatted");
    setProposal({ kind: "fmt", title: "Format with gno fmt", summary: `${r.formatted.length} file(s) would change.`, notes: [], files: r.formatted, source: "gno fmt" });
  };

  const runSecurity = () => {
    const res = analyze(files, project?.pkgPath);
    setFindings(res.findings);
    setBottomOpen(true);
    setBottomTab("security");
  };

  const runAiReview = async () => {
    const statics = findings ?? analyze(files, project?.pkgPath).findings;
    setFindings(statics);
    setAiReview("running");
    try {
      const res = await api.ai({
        task: "security",
        files: files.filter((f) => f.path.endsWith(".gno") && !f.path.endsWith("_test.gno")),
        pkgPath: project?.pkgPath,
        context: statics.length ? "Static findings already reported:\n" + statics.map((f) => `${f.ruleId} ${f.file}:${f.line} ${f.title}`).join("\n") : "No static findings.",
      });
      if (res.kind === "findings") {
        setAiFindings(res.findings);
        setAiReview(res.discarded ? `Discarded ${res.discarded} AI finding(s) that referenced non-existent lines.` : "idle");
      } else setAiReview("Unexpected AI response.");
    } catch (e) {
      setAiReview((e as Error).message);
    }
  };

  const explainErrors = async () => {
    setExplaining(true);
    try {
      const res = await api.ai({ task: "explain_error", files, pkgPath: project?.pkgPath, context: failureContext({ validation, lint: lastLint, test: lastTest }) || diagnostics.map((d) => `${d.file}:${d.line}: ${d.message}`).join("\n") });
      if (res.kind === "diagnosis") setDiagnosis(res);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExplaining(false);
    }
  };

  // ---------- unified loop ----------
  const patchStep = (id: PipelineStep["id"], patch: Partial<PipelineStep>) =>
    setReport((r) => (r ? { ...r, steps: r.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) } : r));

  const persistReport = (r: DevReport | null) => {
    if (r) void saveReport(r);
  };

  const runLoop = async () => {
    if (!project) return;
    const base: DevReport = {
      id: uid("r_"), projectId: project.id, projectName: project.name, pkgPath: project.pkgPath, createdAt: Date.now(), steps: initialSteps(),
      toolchain: health?.exec.available ? `${health.exec.mode}${health.exec.version ? ` · ${health.exec.version}` : ""}` : "unavailable",
    };
    setReport(base);
    setBottomOpen(true);
    setBottomTab("loop");
    taskRef.current = "loop";
    setRunning("loop");
    let run: Awaited<ReturnType<typeof runChecks>>;
    try {
      run = await runChecks(files, project.pkgPath, (a, fs) => exec(a, fs), patchStep);
    } finally {
      taskRef.current = null;
      setRunning(null);
    }
    setValidation(run.validation);
    setFindings(run.security);
    setReport((r) => {
      if (!r) return r;
      const failing = run.lint?.status !== "success" || run.test?.status !== "success" || run.validation.some((d) => d.severity === "error");
      const next: DevReport = {
        ...r, validation: run.validation, fmt: run.fmt, lint: run.lint, test: run.test, security: run.security,
        steps: r.steps.map((s) =>
          s.id === "fix" ? { ...s, status: failing && run.lint ? "pending" : "skipped", summary: failing && run.lint ? "Waiting: ask AI for a fix, or edit the code yourself" : "Nothing to fix" } : s,
        ),
      };
      persistReport(next);
      return next;
    });
  };

  const fixWithAi = async () => {
    const r = reportRef.current;
    if (!r) return;
    patchStep("fix", { status: "running", summary: "Asking AI for a fix…" });
    try {
      const res = await api.ai({ task: "fix", files, pkgPath: project?.pkgPath, context: failureContext(r) });
      if (res.kind === "files" && res.files.length) {
        setProposal({ kind: "fix", title: "AI fix proposal", summary: res.summary, notes: res.notes, files: res.files, rejected: res.rejected, source: `AI · ${res.model}` });
        patchStep("fix", { status: "pending", summary: "Proposal ready: review the diff" });
      } else {
        patchStep("fix", { status: "failure", summary: "The AI returned no changes" });
      }
    } catch (e) {
      patchStep("fix", { status: "failure", summary: (e as Error).message });
    }
  };

  const retest = async (fs: ProjectFile[] = files) => {
    const r = reportRef.current;
    if (!r || taskRef.current) return;
    patchStep("retest", { status: "running", summary: undefined, startedAt: Date.now() });
    taskRef.current = "retest";
    setRunning("retest");
    let lint: ExecResult;
    let test: ExecResult | undefined;
    try {
      lint = await exec("lint", fs);
      test = lint.status === "success" ? await exec("test", fs) : undefined;
    } finally {
      taskRef.current = null;
      setRunning(null);
    }
    const cmp = compareTests(r.test?.tests, test?.tests);
    const ok = lint.status === "success" && test?.status === "success";
    const summary = lint.status !== "success"
      ? "Still does not compile"
      : `${cmp.fixed.length} fixed, ${cmp.stillFailing.length} still failing, ${cmp.newlyFailing.length} newly failing`;
    setReport((cur) => {
      if (!cur) return cur;
      const next: DevReport = {
        ...cur, retestLint: lint, retest: test,
        retestComparison: { ...cmp, compileBefore: cur.lint?.status, compileAfter: lint.status },
        steps: cur.steps.map((s) => {
          if (s.id === "retest") return { ...s, status: ok ? "success" : "failure", summary, finishedAt: Date.now() };
          // Retest without an applied AI fix: the code was changed by hand.
          if (s.id === "fix" && !cur.fixesApplied?.length && (s.status === "pending" || s.status === "skipped"))
            return { ...s, status: "skipped", summary: "No AI fix applied; retested the current code" };
          return s;
        }),
      };
      persistReport(next);
      return next;
    });
  };

  const applyProposal = async (accepted: ProjectFile[]) => {
    if (!project || !proposal) return;
    await addSnapshot(project.id, `Before ${proposal.title}`, files);
    const map = new Map(files.map((f) => [f.path, f]));
    for (const f of accepted) map.set(f.path, f);
    const nextFiles = [...map.values()];
    setFiles(nextFiles);
    await persist(nextFiles, `Applied: ${proposal.title}`);
    for (const f of accepted) if (!tabs.includes(f.path)) setTabs((t) => [...t, f.path]);
    const kind = proposal.kind;
    const summary = proposal.summary;
    const source = proposal.source;
    setProposal(null);
    toast.success(`Applied ${accepted.length} file(s)`);
    if (kind === "fix" && reportRef.current) {
      setReport((cur) => {
        if (!cur) return cur;
        const next: DevReport = {
          ...cur,
          fixesApplied: [...(cur.fixesApplied ?? []), { at: Date.now(), summary, files: accepted.map((f) => f.path), source }],
          steps: cur.steps.map((s) => (s.id === "fix" ? { ...s, status: "success", summary: `Applied ${accepted.length} file(s) after review` } : s)),
        };
        persistReport(next);
        return next;
      });
      await retest(nextFiles);
    }
  };

  const onDeployed = (d: import("@/lib/types").DeploymentRecord, v?: import("@/lib/forge/verify").Verification) => {
    setReport((cur) => {
      if (!cur) return cur;
      const next: DevReport = {
        ...cur,
        deployment: d,
        verification: v ? { ...v, meta: v.meta ? { status: v.meta.status, creator: v.meta.creator, height: v.meta.height } : undefined } : cur.verification,
        steps: cur.steps.map((s) => {
          if (s.id === "deploy") return { ...s, status: d.status === "failed" ? "failure" : "success", summary: d.status === "failed" ? d.error : `${d.pkgPath} · ${d.status}` };
          if (s.id === "verify" && v) {
            const ok = v.meta?.status === "live" && v.renderOk !== false && !v.missingFiles?.length;
            return { ...s, status: ok ? "success" : v.meta?.status === "inert" ? "blocked" : "failure", summary: v.meta ? `qpkgmeta: ${v.meta.status}${v.renderOk !== undefined ? `, Render ${v.renderOk ? "OK" : "failed"}` : ""}` : v.metaError };
          }
          return s;
        }),
      };
      persistReport(next);
      return next;
    });
  };

  const verifyAgain = async () => {
    const d = reportRef.current?.deployment;
    if (!d) return;
    patchStep("verify", { status: "running" });
    const v = await verifyDeployment(d.networkId, d.pkgPath, deploymentFiles(files, d.pkgPath).map((f) => f.path));
    onDeployed({ ...d, status: v.meta?.status === "live" ? "live" : v.meta?.status === "inert" ? "inert" : d.status }, v);
  };

  const downloadZip = () => {
    if (!project) return;
    const data: Record<string, Uint8Array> = {};
    for (const f of files) data[f.path] = strToU8(f.content);
    const zip = zipSync(data, { level: 6 });
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.pkgPath.split("/").pop() || "package"}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // keyboard: Ctrl+S handled by Monaco; global fallback
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save]);

  if (loaded === "loading") return <LoadingBlock label="Loading project…" />;
  if (loaded === "missing" || !project)
    return <EmptyState title="Project not found" description="It may have been deleted, or it was created in another browser (projects are stored locally)." action={<Button asChild variant="secondary"><Link href="/forge">Back to projects</Link></Button>} />;

  const activeFile = files.find((f) => f.path === active);
  const execOk = health?.exec.available;
  const allFindings = [...(findings ?? []), ...aiFindings];

  return (
    <div className="flex h-full flex-col">
      {/* toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border bg-surface px-2">
        <Button asChild variant="ghost" size="icon"><Link href="/forge" aria-label="Back to projects"><ChevronLeft /></Link></Button>
        <div className="mr-2 min-w-0">
          <div className="flex items-center gap-1.5 truncate text-[13px] font-medium">
            {project.name}
            {isDirty && <span className="size-1.5 rounded-full bg-warning" title="Unsaved changes" />}
          </div>
          <div className="truncate font-mono text-[10.5px] text-subtle">{project.pkgPath}</div>
        </div>
        <div className="mx-1 h-5 w-px bg-border" />
        <Tip content="Save (Ctrl+S)"><Button size="sm" variant="ghost" onClick={save} disabled={!isDirty}><Save />Save</Button></Tip>
        <Tip content="Check package structure, gnomod.toml and imports"><Button size="sm" variant="ghost" onClick={runValidate}><CircleCheck />Validate</Button></Tip>
        <Tip content={execOk ? "gno fmt" : health?.exec.detail}><Button size="sm" variant="ghost" onClick={runFormat} disabled={!!running || !execOk}><Wand2 />Format</Button></Tip>
        <Tip content={execOk ? "Type-check with gno lint" : health?.exec.detail}><Button size="sm" variant="ghost" onClick={runCompile} disabled={!!running || !execOk}>{running === "lint" ? <Loader2 className="animate-spin" /> : <Play />}Compile</Button></Tip>
        <Tip content={execOk ? "gno test -v" : health?.exec.detail}><Button size="sm" variant="ghost" onClick={runTests} disabled={!!running || !execOk}>{running === "test" ? <Loader2 className="animate-spin" /> : <FlaskConical />}Test</Button></Tip>
        <Tip content="Static security analysis"><Button size="sm" variant="ghost" onClick={runSecurity}><ShieldCheck />Security</Button></Tip>
        <Tip content="Validate → Compile → Test → Security → Fix → Retest → Deploy → Verify"><Button size="sm" variant="secondary" onClick={runLoop} disabled={!!running}>{running === "loop" ? <Loader2 className="animate-spin" /> : <Workflow />}Run loop</Button></Tip>
        <div className="ml-auto flex items-center gap-1.5">
          {isDirty && <span className="hidden text-[11px] text-subtle xl:inline">Checks run on editor contents, saved or not</span>}
          <Button size="sm" variant={aiOpen ? "secondary" : "ghost"} onClick={() => setAiOpen(!aiOpen)}><Bot />AI</Button>
          <Button size="sm" variant="primary" onClick={() => setDeployOpen(true)}><Rocket />Deploy</Button>
          <Dropdown>
            <DropdownTrigger asChild><Button size="icon" variant="ghost" aria-label="More"><MoreHorizontal /></Button></DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => setHistoryOpen(true)}><History />History</DropdownItem>
              <DropdownItem onSelect={downloadZip}><Download />Download .zip</DropdownItem>
              <DropdownItem onSelect={() => setRenameProject(project.name)}><Pencil />Rename project</DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger onSelect={() => setDeleteProjectOpen(true)}><Trash2 className="!text-danger" />Delete project</DropdownItem>
            </DropdownContent>
          </Dropdown>
        </div>
      </div>

      {!execOk && health && (
        <Notice tone="warning" className="m-2 mb-0">Toolchain unavailable: {health.exec.detail} Format, Compile and Test are disabled; validation and security analysis still work.</Notice>
      )}

      <div className="flex min-h-0 flex-1">
        {/* explorer */}
        <div className="w-56 shrink-0 border-r border-border bg-surface">
          <FileTree
            paths={files.map((f) => f.path)}
            folders={project.folders}
            active={active}
            dirty={dirty}
            problemCounts={problemCounts}
            onOpen={(p) => openFile(p)}
            onNewFile={(dir) => setPathDialog({ mode: "file", base: dir, value: "" })}
            onNewFolder={(dir) => setPathDialog({ mode: "folder", base: dir, value: "" })}
            onRename={(p, dir) => setPathDialog({ mode: "rename", base: p, dir, value: p.split("/").pop()! })}
            onDelete={(p, dir) => setToDelete({ path: p, dir })}
          />
        </div>

        {/* editor + bottom */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-8 shrink-0 items-stretch overflow-x-auto border-b border-border bg-surface">
            {tabs.map((t) => (
              <div
                key={t}
                className={cn("group flex cursor-pointer items-center gap-1.5 border-r border-border px-3 text-xs", t === active ? "bg-[#0b0b0e] text-fg" : "text-muted hover:text-fg")}
                onClick={() => setActive(t)}
                onAuxClick={(e) => e.button === 1 && closeTab(t)}
              >
                <span className={cn("font-mono", problemCounts.get(t) && "text-danger")}>{t}</span>
                {dirty.has(t) ? (
                  <span className="size-1.5 rounded-full bg-fg/70 group-hover:hidden" />
                ) : null}
                <button className={cn("rounded p-0.5 hover:bg-hover cursor-pointer", dirty.has(t) ? "hidden group-hover:block" : "opacity-0 group-hover:opacity-100")} onClick={(e) => { e.stopPropagation(); closeTab(t); }} aria-label={`Close ${t}`}>
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {activeFile ? (
              <CodeEditor
                ref={editorRef}
                projectId={project.id}
                path={activeFile.path}
                value={activeFile.content}
                onChange={(v) => updateFile(activeFile.path, v)}
                onSave={save}
                diagnostics={diagnostics}
                allPaths={files.map((f) => f.path)}
              />
            ) : (
              <EmptyState title="No file open" description="Select a file in the explorer." />
            )}
          </div>

          {/* bottom panel */}
          <div className={cn("flex shrink-0 flex-col border-t border-border bg-surface", bottomOpen ? "h-[38%] min-h-48" : "h-8")}>
            <Tabs value={bottomTab} onValueChange={(v) => { setBottomTab(v as BottomTab); setBottomOpen(true); }}>
              <TabsList className="h-8 border-b-0">
                <TabsTrigger value="problems">Problems {diagnostics.length > 0 && <Badge tone={diagnostics.some((d) => d.severity === "error") ? "danger" : "warning"}>{diagnostics.length}</Badge>}</TabsTrigger>
                <TabsTrigger value="output">Output {running && running !== "loop" && running !== "retest" && <Spinner className="size-3" />}</TabsTrigger>
                <TabsTrigger value="tests">Tests {lastTest?.tests && <Badge tone={lastTest.tests.some((t) => t.status === "fail") ? "danger" : "success"}>{lastTest.tests.filter((t) => t.status === "pass").length}/{lastTest.tests.length}</Badge>}</TabsTrigger>
                <TabsTrigger value="security">Security {findings && <Badge tone={allFindings.some((f) => f.severity === "critical" || f.severity === "high") ? "danger" : "neutral"}>{allFindings.length}</Badge>}</TabsTrigger>
                <TabsTrigger value="loop"><Workflow />Loop &amp; report</TabsTrigger>
                <button className="ml-auto px-2 text-[11px] text-muted hover:text-fg cursor-pointer" onClick={() => setBottomOpen(!bottomOpen)}>{bottomOpen ? "Hide" : "Show"}</button>
              </TabsList>
            </Tabs>
            {bottomOpen && (
              <div role="tabpanel" aria-label={bottomTab} className="min-h-0 flex-1 overflow-y-auto border-t border-border">
                {bottomTab === "problems" && (
                  <>
                    <ProblemsList diagnostics={diagnostics} onOpen={openFile} onExplain={health?.ai.configured ? explainErrors : undefined} explaining={explaining} />
                    {diagnosis && <div className="border-t border-border p-3"><DiagnosisView d={diagnosis} /></div>}
                  </>
                )}
                {bottomTab === "output" && <OutputView runs={runs} running={running && running !== "loop" && running !== "retest" ? running : null} />}
                {bottomTab === "tests" && (
                  <TestsView
                    result={lastTest}
                    onOpenTest={(name) => {
                      const f = files.find((x) => x.path.endsWith("_test.gno") && new RegExp(`func ${name}\\(`).test(x.content));
                      if (f) openFile(f.path, f.content.split("\n").findIndex((l) => l.includes(`func ${name}(`)) + 1);
                    }}
                  />
                )}
                {bottomTab === "security" && (
                  findings === null ? (
                    <EmptyState icon={<ShieldCheck />} title="Not analyzed yet" description="Run the static analyzer: 13 rules derived from the official Gno security guide. It is a review aid, not an audit." action={<Button variant="secondary" onClick={runSecurity}>Run static analysis</Button>} />
                  ) : (
                    <FindingsList
                      findings={allFindings}
                      onOpen={(f, l) => openFile(f, l)}
                      header={
                        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] text-muted">
                          <span>{findings.length} static · {aiFindings.length} AI</span>
                          <Button size="sm" variant="ghost" onClick={runSecurity}>Re-run static</Button>
                          {health?.ai.configured && <Button size="sm" variant="ghost" onClick={runAiReview} disabled={aiReview === "running"}>{aiReview === "running" ? <Spinner /> : <Bot />}AI review</Button>}
                          {aiReview !== "idle" && aiReview !== "running" && <span className="text-warning">{aiReview}</span>}
                          <span className="ml-auto text-subtle">Heuristic checks, not a formal audit</span>
                        </div>
                      }
                    />
                  )
                )}
                {bottomTab === "loop" && (
                  <LoopView
                    report={report}
                    busy={running}
                    aiConfigured={Boolean(health?.ai.configured)}
                    onRun={runLoop}
                    onFix={fixWithAi}
                    onRetest={() => retest()}
                    onDeploy={() => setDeployOpen(true)}
                    onVerify={verifyAgain}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {aiOpen && (
          <div className="w-[360px] shrink-0 border-l border-border">
            <AiPanel
              ref={aiRef}
              files={files}
              pkgPath={project.pkgPath}
              activeFile={active}
              getSelection={() => editorRef.current?.getSelection() ?? ""}
              onProposal={(p) => setProposal({ ...p, kind: "ai" })}
              onClose={() => setAiOpen(false)}
            />
          </div>
        )}
      </div>

      <ReviewDialog proposal={proposal} current={files} onClose={() => {
        if (proposal?.kind === "fix") patchStep("fix", { status: "pending", summary: "Proposal discarded" });
        setProposal(null);
      }} onApply={applyProposal} />

      <DeployDialog open={deployOpen} onOpenChange={setDeployOpen} project={{ ...project, files }} exec={(a) => exec(a)} onDeployed={onDeployed} />

      <HistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        projectId={project.id}
        onRestore={async (snapFiles, label) => {
          await addSnapshot(project.id, "Before restore", files);
          setFiles(snapFiles);
          await persist(snapFiles, `Restored: ${label}`);
          setTabs((t) => t.filter((p) => snapFiles.some((f) => f.path === p)));
          setHistoryOpen(false);
          toast.success("Snapshot restored");
        }}
      />

      <Dialog open={Boolean(pathDialog)} onOpenChange={(o) => !o && setPathDialog(null)}>
        {pathDialog && (
          <DialogContent title={pathDialog.mode === "rename" ? `Rename ${pathDialog.base}` : pathDialog.mode === "folder" ? "New folder" : "New file"} description={pathDialog.base && pathDialog.mode !== "rename" ? `in ${pathDialog.base}/` : undefined}>
            <form onSubmit={(e) => { e.preventDefault(); applyPathDialog(); }} className="space-y-2">
              <Label htmlFor="pathname">Name</Label>
              <Input id="pathname" autoFocus value={pathDialog.value} onChange={(e) => setPathDialog({ ...pathDialog, value: e.target.value })} placeholder={pathDialog.mode === "folder" ? "filetests" : "helpers.gno"} className="font-mono" />
              {pathDialog.mode === "file" && <p className="text-[11px] text-subtle">Only root-level .gno, .toml and .md files (and filetests/*_filetest.gno) are part of a Gno package.</p>}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setPathDialog(null)}>Cancel</Button>
                <Button type="submit" variant="primary" disabled={!pathDialog.value.trim()}>{pathDialog.mode === "rename" ? "Rename" : "Create"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={renameProject !== null} onOpenChange={(o) => !o && setRenameProject(null)}>
        <DialogContent title="Rename project" description="The display name only. The package path is set in gnomod.toml.">
          <form onSubmit={async (e) => { e.preventDefault(); if (renameProject?.trim()) { await persist(files, "Renamed project", { name: renameProject.trim() }); setRenameProject(null); } }}>
            <Input autoFocus value={renameProject ?? ""} onChange={(e) => setRenameProject(e.target.value)} />
            <DialogFooter><Button type="submit" variant="primary">Rename</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.path}?`}
        description={toDelete?.dir ? "The folder and every file inside it will be deleted. A snapshot is kept in History." : "The file will be deleted. A snapshot is kept in History."}
        confirmLabel="Delete"
        danger
        onConfirm={doDelete}
      />
      <ConfirmDialog
        open={deleteProjectOpen}
        onOpenChange={setDeleteProjectOpen}
        title={`Delete project “${project.name}”?`}
        description="This permanently removes the project and its history from this browser. Deployed packages are not affected."
        confirmLabel="Delete project"
        danger
        onConfirm={async () => {
          await deleteProject(project.id);
          toast.success("Project deleted");
          router.push("/forge");
        }}
      />
    </div>
  );
}

function HistoryDialog({ open, onOpenChange, projectId, onRestore }: { open: boolean; onOpenChange: (o: boolean) => void; projectId: string; onRestore: (files: ProjectFile[], label: string) => void }) {
  const { data, loading } = useStored(() => listSnapshots(projectId), [`snapshots:${projectId}`], []);
  const [confirm, setConfirm] = React.useState<null | { files: ProjectFile[]; label: string }>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="History" description="Snapshots are taken on save, before AI or formatting changes, and before restores (latest 40).">
        {loading ? <LoadingBlock /> : !data.length ? <EmptyState title="No snapshots yet" description="Save the project to create the first snapshot." /> : (
          <div className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-md border border-border">
            {data.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-fg">{s.label}</div>
                  <div className="text-subtle">{new Date(s.createdAt).toLocaleString()} · {timeAgo(s.createdAt)} · {s.files.length} files</div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setConfirm({ files: s.files, label: s.label })}>Restore</Button>
              </div>
            ))}
          </div>
        )}
        <ConfirmDialog
          open={Boolean(confirm)}
          onOpenChange={(o) => !o && setConfirm(null)}
          title="Restore this snapshot?"
          description="The current files are replaced. A snapshot of the current state is saved first, so this can be undone."
          confirmLabel="Restore"
          onConfirm={() => confirm && onRestore(confirm.files, confirm.label)}
        />
      </DialogContent>
    </Dialog>
  );
}

