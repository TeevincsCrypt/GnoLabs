import type { DevReport, ExecResult } from "../types";
import { testSummary } from "./pipeline";

const ICON: Record<string, string> = { success: "✅", failure: "❌", blocked: "⚠️", skipped: "⏭️", pending: "·", running: "…" };

function execLine(label: string, r?: ExecResult): string {
  if (!r) return `- ${label}: not run`;
  return `- ${label}: \`${r.command}\` → **${r.status}** (exit ${r.exitCode ?? "n/a"}, ${r.durationMs} ms)`;
}

/** Markdown report built only from recorded results. */
export function reportMarkdown(r: DevReport): string {
  const out: string[] = [];
  out.push(`# Development report: ${r.projectName}`);
  out.push("");
  out.push(`- Package: \`${r.pkgPath}\``);
  out.push(`- Generated: ${new Date(r.createdAt).toISOString()}`);
  if (r.toolchain) out.push(`- Toolchain: ${r.toolchain}`);
  out.push("");
  out.push("## Pipeline");
  out.push("");
  out.push("| Step | Status | Result |");
  out.push("|---|---|---|");
  for (const s of r.steps) out.push(`| ${s.label} | ${ICON[s.status] ?? ""} ${s.status} | ${(s.summary ?? "").replace(/\|/g, "\\|")} |`);
  out.push("");
  if (r.validation?.length) {
    out.push("## Validation");
    for (const d of r.validation) out.push(`- [${d.severity}] ${d.file}:${d.line} ${d.message}`);
    out.push("");
  }
  out.push("## Toolchain runs");
  out.push(execLine("Format", r.fmt));
  out.push(execLine("Compile", r.lint));
  out.push(execLine("Test", r.test));
  if (r.test) out.push(`  - ${testSummary(r.test)}`);
  for (const t of r.test?.tests ?? []) out.push(`  - ${t.status === "pass" ? "PASS" : t.status === "fail" ? "FAIL" : "SKIP"} ${t.name}${t.gas !== undefined ? ` (${t.gas} gas)` : ""}`);
  const compileErrors = r.lint?.diagnostics.filter((d) => d.severity === "error") ?? [];
  if (compileErrors.length) {
    out.push("");
    out.push("### Compile errors");
    for (const d of compileErrors) out.push(`- ${d.file}:${d.line}:${d.column ?? 0} ${d.message}`);
  }
  out.push("");
  out.push("## Security (static analysis + optional AI review)");
  out.push("");
  out.push("_Heuristic checks based on the Gno security guide. Not a formal audit._");
  out.push("");
  if (!r.security?.length) out.push("No findings.");
  for (const f of r.security ?? []) out.push(`- **${f.severity.toUpperCase()}** [${f.source === "ai" ? "AI, unverified" : f.ruleId}] ${f.title} — ${f.file}:${f.line}`);
  out.push("");
  if (r.fixesApplied?.length) {
    out.push("## Fixes applied (reviewed by the developer)");
    for (const f of r.fixesApplied) out.push(`- ${new Date(f.at).toISOString()} · ${f.source}: ${f.summary || "(no summary)"} — files: ${f.files.join(", ")}`);
    out.push("");
  }
  if (r.retest || r.retestLint) {
    out.push("## Retest");
    out.push(execLine("Compile", r.retestLint));
    out.push(execLine("Test", r.retest));
    const c = r.retestComparison;
    if (c) {
      out.push(`- Fixed: ${c.fixed.length ? c.fixed.join(", ") : "none"}`);
      out.push(`- Still failing: ${c.stillFailing.length ? c.stillFailing.join(", ") : "none"}`);
      out.push(`- Newly failing: ${c.newlyFailing.length ? c.newlyFailing.join(", ") : "none"}`);
      out.push(`- Still passing: ${c.stillPassing}`);
      if (c.added.length) out.push(`- New tests: ${c.added.join(", ")}`);
      if (c.removed.length) out.push(`- Removed tests: ${c.removed.join(", ")}`);
    }
    out.push("");
  }
  if (r.deployment) {
    const d = r.deployment;
    out.push("## Deployment");
    out.push(`- Network: ${d.networkId} (${d.chainId})`);
    out.push(`- Path: \`${d.pkgPath}\``);
    out.push(`- Status: ${d.status}`);
    if (d.txHash) out.push(`- Tx hash: \`${d.txHash}\``);
    if (d.height) out.push(`- Height: ${d.height}`);
    if (d.gasUsed !== undefined) out.push(`- Gas used: ${d.gasUsed} / ${d.gasWanted}`);
    if (d.error) out.push(`- Error: ${d.error}`);
    out.push("");
  }
  if (r.verification) {
    const v = r.verification;
    out.push("## Verification (read back from chain)");
    out.push(`- Checked: ${new Date(v.checkedAt).toISOString()}`);
    if (v.meta) out.push(`- vm/qpkgmeta status: ${v.meta.status}${v.meta.creator ? `, creator ${v.meta.creator}` : ""}${v.meta.height ? `, height ${v.meta.height}` : ""}`);
    if (v.metaError) out.push(`- Error: ${v.metaError}`);
    if (v.files) out.push(`- Files on chain: ${v.files.join(", ")}`);
    if (v.missingFiles?.length) out.push(`- Missing files: ${v.missingFiles.join(", ")}`);
    if (v.renderOk !== undefined) out.push(`- Render(): ${v.renderOk ? "OK" : `failed (${v.renderError})`}`);
  }
  return out.join("\n") + "\n";
}
