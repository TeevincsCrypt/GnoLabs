import type { ProjectFile, SecurityFinding } from "../types";
import { parseFile, type ParsedFile } from "./scanner";
import { RULES } from "./rules";

export { RULES } from "./rules";
export { parseFile } from "./scanner";

export interface AnalysisResult {
  findings: SecurityFinding[];
  filesAnalyzed: string[];
  rulesRun: { id: string; title: string; severity: string; reference: string }[];
  durationMs: number;
}

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;

export function analyze(files: ProjectFile[], pkgPath?: string): AnalysisResult {
  const started = Date.now();
  const gno = files.filter((f) => f.path.endsWith(".gno"));
  const parsed: ParsedFile[] = gno.map((f) => parseFile(f.path, f.content));
  const nonTest = parsed.filter((p) => !p.path.endsWith("_test.gno") && !p.path.endsWith("_filetest.gno"));
  const packageVars = new Set(nonTest.flatMap((p) => p.vars.map((v) => v.name)));
  const isRealm = pkgPath ? pkgPath.startsWith("gno.land/r/") : true;
  const ctx = { files: parsed, pkgPath, isRealm, packageVars };

  const findings: SecurityFinding[] = [];
  const seen = new Set<string>();
  for (const rule of RULES) {
    rule.run(ctx, (f) => {
      const key = `${rule.id}:${f.file}:${f.line}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push({
        id: key,
        ruleId: rule.id,
        title: rule.title,
        ...f,
        severity: f.severity ?? rule.severity,
        source: "static",
        reference: rule.reference,
      });
    });
  }
  findings.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.file.localeCompare(b.file) || a.line - b.line,
  );
  return {
    findings,
    filesAnalyzed: gno.map((f) => f.path),
    rulesRun: RULES.map((r) => ({ id: r.id, title: r.title, severity: r.severity, reference: r.reference })),
    durationMs: Date.now() - started,
  };
}
