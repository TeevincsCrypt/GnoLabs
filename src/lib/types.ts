/** Shared domain types used by the client, the API routes and the worker. */

export interface ProjectFile {
  path: string; // relative, forward slashes, e.g. "counter.gno" or "filetests/x_filetest.gno"
  content: string;
}

export interface Project {
  id: string;
  name: string;
  templateId?: string;
  /** module path in gnomod.toml */
  pkgPath: string;
  files: ProjectFile[];
  /** empty folders the user created (files imply their own folders) */
  folders: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectSnapshot {
  id: string;
  projectId: string;
  createdAt: number;
  label: string;
  files: ProjectFile[];
}

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface Diagnostic {
  file: string;
  line: number;
  column?: number;
  message: string;
  code?: string;
  severity: "error" | "warning" | "info";
  source: "gno-lint" | "gno-test" | "gno-fmt" | "validator";
}

export type ExecAction = "fmt" | "lint" | "test";

export type ExecStatus =
  | "success"
  | "failure" // the tool ran and reported problems
  | "toolchain_unavailable"
  | "dependency_missing"
  | "timeout"
  | "error"; // GnoStudio could not run the tool

export interface TestCase {
  name: string;
  status: "pass" | "fail" | "skip";
  durationMs?: number;
  gas?: number;
  output?: string;
}

export interface ExecResult {
  action: ExecAction;
  status: ExecStatus;
  exitCode: number | null;
  durationMs: number;
  command: string;
  stdout: string;
  stderr: string;
  diagnostics: Diagnostic[];
  tests?: TestCase[];
  /** fmt: files whose formatting would change, with the formatted content */
  formatted?: ProjectFile[];
  toolchain?: { version?: string; mode: string };
  message?: string;
}

export interface SecurityFinding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  description: string;
  explanation: string;
  remediation: string;
  file: string;
  line: number;
  snippet?: string;
  /** static = deterministic rule match; ai = model heuristic, unverified */
  source: "static" | "ai";
  reference?: string;
}

export interface PipelineStep {
  id: "validate" | "format" | "compile" | "test" | "security" | "inspect" | "fix" | "retest" | "deploy" | "verify";
  label: string;
  status: "pending" | "running" | "success" | "failure" | "skipped" | "blocked";
  startedAt?: number;
  finishedAt?: number;
  summary?: string;
}

export interface DevReport {
  id: string;
  projectId: string;
  projectName: string;
  pkgPath: string;
  createdAt: number;
  steps: PipelineStep[];
  validation?: Diagnostic[];
  lint?: ExecResult;
  test?: ExecResult;
  retest?: ExecResult;
  security?: SecurityFinding[];
  fmt?: ExecResult;
  fixesApplied?: { at: number; summary: string; files: string[]; source: string }[];
  retestComparison?: {
    fixed: string[];
    stillFailing: string[];
    newlyFailing: string[];
    stillPassing: number;
    added: string[];
    removed: string[];
    compileBefore?: ExecStatus;
    compileAfter?: ExecStatus;
  };
  retestLint?: ExecResult;
  deployment?: DeploymentRecord;
  verification?: {
    checkedAt: number;
    meta?: { status: string; creator?: string; height?: number };
    metaError?: string;
    files?: string[];
    missingFiles?: string[];
    renderOk?: boolean;
    renderError?: string;
  };
  toolchain?: string;
}

export interface DeploymentRecord {
  id: string;
  projectId?: string;
  projectName?: string;
  networkId: string;
  chainId: string;
  pkgPath: string;
  creator?: string;
  method: "adena" | "gnokey";
  txHash?: string;
  height?: string;
  status: "prepared" | "submitted" | "committed" | "failed" | "inert" | "live" | "unknown";
  error?: string;
  gasWanted?: number;
  gasUsed?: number;
  createdAt: number;
  updatedAt: number;
}

export interface BuildRecord {
  id: string;
  projectId: string;
  projectName: string;
  action: ExecAction;
  status: ExecStatus;
  createdAt: number;
  durationMs: number;
  passed?: number;
  failed?: number;
  errors?: number;
}
