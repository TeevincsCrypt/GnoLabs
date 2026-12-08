import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile, access } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ExecAction, ExecResult, ProjectFile } from "../types";
import { EXEC_LIMITS, validateRelativePath } from "./limits";
import { packageFiles } from "./package-files";
import { parseDiagnostics, parseMissingDependencies, parseTests, relativize } from "./parse";
import { Semaphore } from "../server/semaphore";

const semaphore = new Semaphore(EXEC_LIMITS.maxConcurrent);

export interface LocalToolchain {
  gnoBin: string;
  gnoRoot?: string;
  gnoHome?: string;
}

export function localToolchainFromEnv(): LocalToolchain {
  return {
    gnoBin: process.env.GNO_BIN || "gno",
    gnoRoot: process.env.GNOROOT || undefined,
    gnoHome: process.env.GNOHOME || undefined,
  };
}

interface ProcResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  outputTooLarge: boolean;
  spawnError?: NodeJS.ErrnoException;
  durationMs: number;
}

/**
 * Runs the gno binary with a fixed argument vector. No shell is involved, the
 * environment is reduced to what gno needs, and the process is killed on
 * timeout. User input never reaches argv: only file contents written to a
 * private temporary directory.
 */
function runGno(tc: LocalToolchain, args: string[], cwd: string): Promise<ProcResult> {
  const env: Record<string, string | undefined> = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    // gno resolves the stdlibs from GNOROOT and the module cache from GNOHOME.
    ...(tc.gnoRoot ? { GNOROOT: tc.gnoRoot } : {}),
    ...(tc.gnoHome ? { GNOHOME: tc.gnoHome } : {}),
    // Outbound HTTPS settings, if any, so gno can fetch missing packages.
    ...(process.env.HTTPS_PROXY ? { HTTPS_PROXY: process.env.HTTPS_PROXY } : {}),
    ...(process.env.SSL_CERT_FILE ? { SSL_CERT_FILE: process.env.SSL_CERT_FILE } : {}),
  };
  const started = Date.now();
  return new Promise((resolve) => {
    execFile(
      tc.gnoBin,
      args,
      { cwd, env: env as NodeJS.ProcessEnv, timeout: EXEC_LIMITS.timeoutMs, maxBuffer: EXEC_LIMITS.maxOutputBytes, killSignal: "SIGKILL" },
      (error, stdout, stderr) => {
        const err = error as (NodeJS.ErrnoException & { killed?: boolean; code?: number | string }) | null;
        const outputTooLarge = err?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER";
        resolve({
          code: err ? (typeof err.code === "number" ? err.code : null) : 0,
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? ""),
          timedOut: Boolean(err?.killed) && !outputTooLarge,
          outputTooLarge,
          spawnError: err && typeof err.code === "string" && !outputTooLarge ? err : undefined,
          durationMs: Date.now() - started,
        });
      },
    );
  });
}

export async function toolchainVersion(tc: LocalToolchain): Promise<{ available: boolean; version?: string; error?: string }> {
  if (tc.gnoBin.includes("/")) {
    try {
      await access(tc.gnoBin, fsConstants.X_OK);
    } catch {
      return { available: false, error: `gno binary not found or not executable at ${tc.gnoBin}` };
    }
  }
  const r = await runGno(tc, ["version"], tmpdir());
  if (r.spawnError) return { available: false, error: `cannot run ${tc.gnoBin}: ${r.spawnError.code}` };
  if (r.code !== 0) return { available: false, error: (r.stderr || r.stdout).trim() };
  return { available: true, version: r.stdout.trim().replace(/^gno version:\s*/, "") };
}

async function materialize(files: ProjectFile[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "gnostudio-"));
  for (const f of files) {
    const target = join(dir, f.path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, f.content, { mode: 0o600 });
  }
  return dir;
}

export function checkFiles(files: unknown): { files?: ProjectFile[]; error?: string } {
  if (!Array.isArray(files)) return { error: "files must be an array" };
  if (files.length === 0) return { error: "no files" };
  if (files.length > EXEC_LIMITS.maxFiles) return { error: `too many files (max ${EXEC_LIMITS.maxFiles})` };
  let total = 0;
  const seen = new Set<string>();
  const out: ProjectFile[] = [];
  for (const f of files) {
    if (!f || typeof f.path !== "string" || typeof f.content !== "string") return { error: "invalid file entry" };
    const bad = validateRelativePath(f.path);
    if (bad) return { error: `${f.path}: ${bad}` };
    if (seen.has(f.path)) return { error: `duplicate file ${f.path}` };
    seen.add(f.path);
    const size = Buffer.byteLength(f.content);
    if (size > EXEC_LIMITS.maxFileBytes) return { error: `${f.path} is larger than ${EXEC_LIMITS.maxFileBytes} bytes` };
    total += size;
    out.push({ path: f.path, content: f.content });
  }
  if (total > EXEC_LIMITS.maxTotalBytes) return { error: `project is larger than ${EXEC_LIMITS.maxTotalBytes} bytes` };
  return { files: out };
}

const ACTION_ARGS: Record<ExecAction, string[]> = {
  // fmt rewrites files in the temp workspace; we diff them against the input.
  fmt: ["fmt", "-w", "."],
  // lint type-checks the package (gno test skips type-checking when a
  // package has no tests, so lint is GnoStudio's compile step).
  lint: ["lint", "."],
  test: ["test", "-v", "."],
};

export async function runLocal(action: ExecAction, input: ProjectFile[], tc = localToolchainFromEnv()): Promise<ExecResult> {
  const files = packageFiles(input);
  const command = `gno ${ACTION_ARGS[action].join(" ")}`;
  const base = { action, command, toolchain: { mode: "local" } } as const;

  if (!files.some((f) => f.path === "gnomod.toml")) {
    return {
      ...base, status: "failure", exitCode: null, durationMs: 0, stdout: "", stderr: "",
      diagnostics: [{ file: "gnomod.toml", line: 1, message: "gnomod.toml is missing", severity: "error", source: "validator" }],
      message: "The project has no gnomod.toml.",
    };
  }

  const release = await semaphore.acquire();
  let dir = "";
  try {
    dir = await materialize(files);
    const r = await runGno(tc, ACTION_ARGS[action], dir);
    const stdout = relativize(r.stdout, dir);
    const stderr = relativize(r.stderr, dir);
    const combined = `${stdout}\n${stderr}`;

    if (r.spawnError) {
      return {
        ...base, status: "toolchain_unavailable", exitCode: null, durationMs: r.durationMs, stdout, stderr, diagnostics: [],
        message: `The gno binary could not be started (${r.spawnError.code}). Install the toolchain with toolchain/install-gno.sh and set GNO_BIN.`,
      };
    }
    if (r.timedOut) {
      return {
        ...base, status: "timeout", exitCode: r.code, durationMs: r.durationMs, stdout, stderr, diagnostics: [],
        message: `gno did not finish within ${EXEC_LIMITS.timeoutMs} ms and was stopped. Check for unbounded loops.`,
      };
    }

    if (r.outputTooLarge) {
      return {
        ...base, status: "error", exitCode: null, durationMs: r.durationMs, stdout: stdout.slice(0, 20000), stderr: stderr.slice(0, 20000),
        diagnostics: [], message: `gno produced more than ${EXEC_LIMITS.maxOutputBytes} bytes of output and was stopped.`,
      };
    }

    const missing = parseMissingDependencies(combined);
    const diagnostics = parseDiagnostics(combined, action === "test" ? "gno-test" : action === "fmt" ? "gno-fmt" : "gno-lint")
      // A missing dependency also surfaces as a generic package error; report it once.
      .filter((d) => !(missing.length && d.code === "gnoUnknownError" && /pkg\/mod\//.test(d.message)));

    const result: ExecResult = {
      ...base,
      status: r.code === 0 ? "success" : "failure",
      exitCode: r.code,
      durationMs: r.durationMs,
      stdout,
      stderr,
      diagnostics,
    };

    if (missing.length) {
      result.status = "dependency_missing";
      result.message =
        `Could not resolve ${missing.join(", ")}. GnoStudio's toolchain resolves imports from its module cache ` +
        `(seeded with the Onyx genesis package set) and otherwise from the chain. Check the import path.`;
      result.diagnostics.unshift(
        ...missing.map((m) => ({
          file: "gnomod.toml", line: 1, message: `unresolved import ${m}`, code: "dependencyMissing",
          severity: "error" as const, source: result.diagnostics[0]?.source ?? ("gno-lint" as const),
        })),
      );
    }

    if (action === "test") {
      // gno test -v writes its per-test results to stderr.
      result.tests = parseTests(`${stdout}\n${stderr}`);
      if (/\[no test files\]/.test(combined)) result.message = "No *_test.gno files: nothing was tested.";
    }

    if (action === "fmt" && r.code === 0) {
      const formatted: ProjectFile[] = [];
      for (const f of files.filter((x) => x.path.endsWith(".gno"))) {
        const after = await readFile(join(dir, f.path), "utf8");
        if (after !== f.content) formatted.push({ path: f.path, content: after });
      }
      result.formatted = formatted;
      result.message = formatted.length ? `${formatted.length} file(s) would be reformatted.` : "All files are formatted.";
    }
    return result;
  } catch (e) {
    return {
      ...base, status: "error", exitCode: null, durationMs: 0, stdout: "", stderr: String(e), diagnostics: [],
      message: "GnoStudio failed to prepare or run the workspace.",
    };
  } finally {
    release();
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
