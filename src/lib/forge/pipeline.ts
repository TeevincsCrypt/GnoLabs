import { analyze } from "../analyzer";
import { validateProject } from "../gno/validate";
import type { DevReport, Diagnostic, ExecResult, PipelineStep, ProjectFile, SecurityFinding, TestCase } from "../types";

export const STEP_ORDER: { id: PipelineStep["id"]; label: string }[] = [
  { id: "validate", label: "Validate" },
  { id: "format", label: "Format" },
  { id: "compile", label: "Compile" },
  { id: "test", label: "Test" },
  { id: "security", label: "Security" },
  { id: "inspect", label: "Inspect" },
  { id: "fix", label: "Fix (AI)" },
  { id: "retest", label: "Retest" },
  { id: "deploy", label: "Deploy" },
  { id: "verify", label: "Verify" },
];

export function initialSteps(): PipelineStep[] {
  return STEP_ORDER.map((s) => ({ ...s, status: "pending" }));
}

type Exec = (action: "fmt" | "lint" | "test", files: ProjectFile[]) => Promise<ExecResult>;

export interface CheckRun {
  validation: Diagnostic[];
  fmt?: ExecResult;
  lint?: ExecResult;
  test?: ExecResult;
  security: SecurityFinding[];
}

const toolchainBlocked = (r: ExecResult) => r.status === "toolchain_unavailable" || r.status === "error" || r.status === "timeout";

/**
 * Runs validate → format check → compile → test → static security over the
 * current files, calling `update` as each step finishes. Every result comes
 * from the real toolchain or the deterministic analyzer.
 */
export async function runChecks(
  files: ProjectFile[],
  pkgPath: string,
  exec: Exec,
  update: (id: PipelineStep["id"], patch: Partial<PipelineStep>) => void,
): Promise<CheckRun> {
  const run: CheckRun = { validation: [], security: [] };
  const start = (id: PipelineStep["id"]) => update(id, { status: "running", startedAt: Date.now(), summary: undefined });
  const done = (id: PipelineStep["id"], status: PipelineStep["status"], summary: string) => update(id, { status, summary, finishedAt: Date.now() });

  start("validate");
  run.validation = validateProject(files);
  const vErr = run.validation.filter((d) => d.severity === "error").length;
  const vWarn = run.validation.filter((d) => d.severity === "warning").length;
  done("validate", vErr ? "failure" : "success", vErr ? `${vErr} error(s), ${vWarn} warning(s)` : vWarn ? `OK with ${vWarn} warning(s)` : "Package structure OK");

  start("format");
  run.fmt = await exec("fmt", files);
  if (toolchainBlocked(run.fmt)) {
    done("format", "blocked", run.fmt.message ?? "Toolchain unavailable");
    for (const id of ["compile", "test"] as const) done(id, "blocked", "Toolchain unavailable");
  } else {
    const n = run.fmt.formatted?.length ?? 0;
    done("format", run.fmt.status === "success" ? "success" : "failure", run.fmt.status === "success" ? (n ? `${n} file(s) would be reformatted` : "Already formatted") : (run.fmt.message ?? "gno fmt reported errors"));

    start("compile");
    run.lint = await exec("lint", files);
    const lErr = run.lint.diagnostics.filter((d) => d.severity === "error").length;
    done(
      "compile",
      run.lint.status === "success" ? "success" : toolchainBlocked(run.lint) ? "blocked" : "failure",
      run.lint.status === "success" ? "Type-check passed (gno lint)" : run.lint.status === "dependency_missing" ? (run.lint.message ?? "Missing dependency") : `${lErr || "Some"} compile error(s)`,
    );

    if (run.lint.status === "success") {
      start("test");
      run.test = await exec("test", files);
      done("test", run.test.status === "success" ? "success" : toolchainBlocked(run.test) ? "blocked" : "failure", testSummary(run.test));
    } else {
      done("test", "skipped", "Skipped: the package does not compile");
    }
  }

  start("security");
  run.security = analyze(files, pkgPath).findings;
  const serious = run.security.filter((f) => f.severity === "critical" || f.severity === "high").length;
  done("security", serious ? "failure" : "success", run.security.length ? `${run.security.length} static finding(s), ${serious} high/critical` : "No static findings");

  start("inspect");
  const failing = run.test?.tests?.filter((t) => t.status === "fail").length ?? 0;
  const compileErrors = run.lint?.diagnostics.filter((d) => d.severity === "error").length ?? 0;
  const issues = vErr + compileErrors + failing + serious;
  done("inspect", issues ? "failure" : "success", issues ? summarizeIssues(vErr, compileErrors, failing, serious) : "No blocking issues found");

  return run;
}

function summarizeIssues(v: number, c: number, t: number, s: number): string {
  const parts = [];
  if (v) parts.push(`${v} validation error(s)`);
  if (c) parts.push(`${c} compile error(s)`);
  if (t) parts.push(`${t} failing test(s)`);
  if (s) parts.push(`${s} high/critical finding(s)`);
  return parts.join(", ");
}

export function testSummary(r: ExecResult): string {
  if (r.status === "toolchain_unavailable") return r.message ?? "Toolchain unavailable";
  if (r.status === "dependency_missing") return r.message ?? "Missing dependency";
  if (r.status === "timeout") return "Tests timed out";
  const tests = r.tests ?? [];
  const pass = tests.filter((t) => t.status === "pass").length;
  const fail = tests.filter((t) => t.status === "fail").length;
  if (!tests.length) return r.status === "success" ? "No tests ran" : "Tests did not run (see output)";
  return `${pass} passed, ${fail} failed`;
}

export interface TestComparison {
  fixed: string[];
  stillFailing: string[];
  newlyFailing: string[];
  stillPassing: number;
  added: string[];
  removed: string[];
}

/** Compares two real test runs by test name. */
export function compareTests(before: TestCase[] = [], after: TestCase[] = []): TestComparison {
  const b = new Map(before.map((t) => [t.name, t.status]));
  const a = new Map(after.map((t) => [t.name, t.status]));
  const out: TestComparison = { fixed: [], stillFailing: [], newlyFailing: [], stillPassing: 0, added: [], removed: [] };
  for (const [name, st] of a) {
    const prev = b.get(name);
    if (prev === undefined) out.added.push(name);
    if (prev === "fail" && st === "pass") out.fixed.push(name);
    else if (prev === "fail" && st === "fail") out.stillFailing.push(name);
    else if (prev === "pass" && st === "fail") out.newlyFailing.push(name);
    else if (prev === "pass" && st === "pass") out.stillPassing++;
    else if (prev === undefined && st === "fail") out.newlyFailing.push(name);
  }
  for (const name of b.keys()) if (!a.has(name)) out.removed.push(name);
  return out;
}

/** Text the AI receives as real toolchain output for fix/explain tasks. */
export function failureContext(r: Partial<DevReport> | CheckRun): string {
  const parts: string[] = [];
  const v = "validation" in r ? r.validation : undefined;
  if (v?.length) parts.push("Validation:\n" + v.map((d) => `${d.file}:${d.line}: ${d.message}`).join("\n"));
  const lint = r.lint;
  if (lint && lint.status !== "success") parts.push(`$ ${lint.command}\n${(lint.stderr || lint.stdout).slice(0, 12000)}`);
  const test = "test" in r ? r.test : undefined;
  if (test && test.status !== "success") parts.push(`$ ${test.command}\n${(test.stdout + "\n" + test.stderr).slice(0, 20000)}`);
  return parts.join("\n\n");
}
