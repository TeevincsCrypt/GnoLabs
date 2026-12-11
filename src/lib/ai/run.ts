import "server-only";
import { AiError, chat } from "./groq";
import { GNO_SYSTEM_PROMPT, numbered, taskInstruction, type AiTask } from "./prompts";
import { validateRelativePath } from "../exec/limits";
import { isPackageFile } from "../exec/package-files";
import type { ProjectFile, SecurityFinding, Severity } from "../types";
import type { AiRequest, AiResponse } from "./types";
export type { AiRequest, AiResponse } from "./types";

export const AI_TASKS: AiTask[] = ["generate", "explain", "improve", "explain_error", "fix", "tests", "docs", "refactor", "security", "tx_explain", "chat"];

const MAX_CONTEXT_CHARS = 180_000;

function buildUserMessage(req: AiRequest): string {
  const parts: string[] = [taskInstruction(req.task).instruction];
  if (req.pkgPath) parts.push(`Package path: ${req.pkgPath}`);
  if (req.files?.length) {
    const withLines = req.task === "security";
    let budget = MAX_CONTEXT_CHARS;
    const blocks: string[] = [];
    // Active file first so it survives truncation.
    const ordered = [...req.files].sort((a, b) => Number(b.path === req.activeFile) - Number(a.path === req.activeFile));
    for (const f of ordered) {
      const body = withLines ? numbered(f.content) : f.content;
      if (body.length > budget) {
        blocks.push(`--- ${f.path} (omitted: context budget exhausted)`);
        continue;
      }
      budget -= body.length;
      blocks.push(`--- ${f.path}\n${body}`);
    }
    parts.push(`Project files:\n${blocks.join("\n\n")}`);
  }
  if (req.activeFile) parts.push(`The developer is focused on ${req.activeFile}.`);
  if (req.selection) parts.push(`Selected code:\n${req.selection.slice(0, 20_000)}`);
  if (req.context) parts.push(`Real data (from the toolchain / chain, do not contradict it):\n${req.context.slice(0, 60_000)}`);
  if (req.prompt) parts.push(`Developer request:\n${req.prompt.slice(0, 8_000)}`);
  return parts.join("\n\n");
}

function parseJsonObject(text: string): Record<string, unknown> {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error("The model did not return valid JSON. Try again.");
  }
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 20) : []);
const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "info"];

export async function runAi(req: AiRequest): Promise<AiResponse> {
  const { json } = taskInstruction(req.task);
  const res = await chat(
    [
      { role: "system", content: GNO_SYSTEM_PROMPT },
      { role: "user", content: buildUserMessage(req) },
    ],
    { json, maxTokens: req.task === "explain" || req.task === "chat" ? 4096 : 8192 },
  );

  if (!json) {
    if (!res.content.trim()) throw new AiError("The model returned an empty answer. Try again.", 502);
    return { kind: "markdown", markdown: res.content, model: res.model };
  }
  const obj = parseJsonObject(res.content);

  if (req.task === "explain_error" || req.task === "tx_explain") {
    const d = {
      kind: "diagnosis" as const,
      explanation: typeof obj.explanation === "string" ? obj.explanation.trim() : "",
      probableCauses: strList(obj.probable_causes),
      suggestedFixes: strList(obj.suggested_fixes),
      model: res.model,
    };
    if (!d.explanation && !d.probableCauses.length && !d.suggestedFixes.length) {
      throw new AiError("The model returned no explanation. Try again.", 502);
    }
    return d;
  }

  if (req.task === "security") {
    const byPath = new Map((req.files ?? []).map((f) => [f.path, f.content.split("\n")]));
    const findings: SecurityFinding[] = [];
    let discarded = 0;
    const raw = Array.isArray(obj.findings) ? obj.findings : [];
    raw.slice(0, 30).forEach((f: Record<string, unknown>, i: number) => {
      const file = String(f.file ?? "");
      const lines = byPath.get(file);
      const line = Math.trunc(Number(f.line));
      const severity = String(f.severity ?? "").toLowerCase() as Severity;
      // Findings that point at a file or line that does not exist are discarded, not shown.
      if (!lines || !Number.isFinite(line) || line < 1 || line > lines.length || !SEVERITIES.includes(severity) || !f.title) {
        discarded++;
        return;
      }
      findings.push({
        id: `AI:${file}:${line}:${i}`,
        ruleId: "AI",
        title: String(f.title).slice(0, 200),
        severity,
        description: String(f.description ?? "").slice(0, 2000),
        explanation: String(f.explanation ?? "").slice(0, 4000),
        remediation: String(f.remediation ?? "").slice(0, 4000),
        file,
        line,
        snippet: lines[line - 1]?.trim(),
        source: "ai",
      });
    });
    return { kind: "findings", findings, discarded, model: res.model };
  }

  const files: ProjectFile[] = [];
  const rejected: { path: string; reason: string }[] = [];
  for (const f of Array.isArray(obj.files) ? obj.files : []) {
    const path = typeof f?.path === "string" ? f.path.replace(/^\.\//, "") : "";
    const content = typeof f?.content === "string" ? f.content : null;
    const bad = validateRelativePath(path) ?? (content === null ? "missing content" : !isPackageFile(path) ? "not a Gno package file" : null);
    if (bad) rejected.push({ path: path || "(empty)", reason: bad });
    else files.push({ path, content: content!.endsWith("\n") ? content! : `${content}\n` });
  }
  return {
    kind: "files",
    summary: typeof obj.summary === "string" ? obj.summary : "",
    files,
    notes: strList(obj.notes),
    rejected,
    model: res.model,
  };
}
