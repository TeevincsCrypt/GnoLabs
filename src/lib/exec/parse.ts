import type { Diagnostic, TestCase } from "../types";

/** Strips the temporary workspace prefix so paths read as project paths. */
export function relativize(text: string, workspace: string): string {
  if (!workspace) return text;
  const w = workspace.endsWith("/") ? workspace : workspace + "/";
  return text.split(w).join("").split(workspace).join(".");
}

// file.gno:12:5: message (code=gnoTypeCheckError)
const DIAG_RE = /^(\.?\/?[\w./-]+\.(?:gno|toml)):(\d+)(?::(\d+))?:\s+(.*?)(?:\s+\(code=([A-Za-z0-9_]+)\))?$/;
// <pkgpath or dir>:0: message (code=...)   or   <dir>: message (code=...)
const PKG_DIAG_RE = /^([\w./-]+?)(?::(\d+))?:\s+(.*?)\s+\(code=([A-Za-z0-9_]+)\)$/;

export function parseDiagnostics(text: string, source: Diagnostic["source"]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (!line) continue;
    const m = DIAG_RE.exec(line);
    if (m) {
      let message = m[4];
      let code = m[5];
      // Type-check messages can continue on tab-indented lines ("\thave ..."),
      // with the (code=...) suffix on the last one.
      while (!code && i + 1 < lines.length && lines[i + 1].startsWith("\t")) {
        const next = lines[++i].trim();
        const c = /\s*\(code=([A-Za-z0-9_]+)\)$/.exec(next);
        if (c) code = c[1];
        message += "\n" + next.replace(/\s*\(code=[A-Za-z0-9_]+\)$/, "");
      }
      out.push({
        file: m[1].replace(/^\.\//, ""),
        line: Number(m[2]),
        column: m[3] ? Number(m[3]) : undefined,
        message,
        code,
        severity: "error",
        source,
      });
      continue;
    }
    const p = PKG_DIAG_RE.exec(line);
    if (p) {
      out.push({ file: "gnomod.toml", line: 1, message: p[3], code: p[4], severity: "error", source });
    }
  }
  return out;
}

/** Packages gno tried to fetch ("gno: downloading <pkg>") that then failed. */
export function parseMissingDependencies(text: string): string[] {
  const tried = [...text.matchAll(/^gno: downloading (\S+)$/gm)].map((m) => m[1]);
  return tried.filter(
    (pkg) =>
      text.includes(`pkg/mod/${pkg}: no such file`) ||
      new RegExp(`(fetch|download)[^\\n]*${pkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(
        text.replace(`gno: downloading ${pkg}`, ""),
      ),
  );
}

/**
 * Parses `gno test -v` output:
 *   === RUN   TestX
 *   <output lines>
 *   --- PASS: TestX (0.00s)
 *   --- GAS:  356695
 */
export function parseTests(stdout: string): TestCase[] {
  const tests: TestCase[] = [];
  const byName = new Map<string, TestCase>();
  let current: { name: string; output: string[] } | null = null;
  for (const raw of stdout.split("\n")) {
    const line = raw.trimEnd();
    const run = /^=== RUN\s+(\S+)/.exec(line);
    if (run) {
      current = { name: run[1], output: [] };
      continue;
    }
    const res = /^--- (PASS|FAIL|SKIP):\s+(\S+)\s+\(([\d.]+)s\)/.exec(line);
    if (res) {
      const tc: TestCase = {
        name: res[2],
        status: res[1] === "PASS" ? "pass" : res[1] === "FAIL" ? "fail" : "skip",
        durationMs: Math.round(Number(res[3]) * 1000),
        output: current && current.name === res[2] ? current.output.join("\n").trim() || undefined : undefined,
      };
      tests.push(tc);
      byName.set(tc.name, tc);
      current = null;
      continue;
    }
    const gas = /^--- GAS:\s+(\d+)/.exec(line);
    if (gas && tests.length) {
      tests[tests.length - 1].gas = Number(gas[1]);
      continue;
    }
    if (current && !/^(ok|FAIL|PASS)\b/.test(line)) {
      // Drop Go runtime stack traces the test runner prints after a panic.
      if (/^(go stacktrace:|goroutine \d+|\t\/|github\.com\/|runtime\/|panic\(\{)/.test(line)) continue;
      current.output.push(raw);
    }
  }
  return tests;
}
