"use client";
import * as React from "react";
import { diffLines } from "diff";
import { cn } from "@/lib/utils";

interface Row {
  kind: "add" | "del" | "ctx" | "gap";
  oldNo?: number;
  newNo?: number;
  text: string;
}

function rows(before: string, after: string, context = 3): Row[] {
  const parts = diffLines(before, after);
  const all: Row[] = [];
  let o = 1;
  let n = 1;
  for (const p of parts) {
    const lines = p.value.replace(/\n$/, "").split("\n");
    for (const l of lines) {
      if (p.added) all.push({ kind: "add", newNo: n++, text: l });
      else if (p.removed) all.push({ kind: "del", oldNo: o++, text: l });
      else all.push({ kind: "ctx", oldNo: o++, newNo: n++, text: l });
    }
  }
  // collapse long unchanged runs
  const keep = all.map((r, i) => r.kind !== "ctx" || all.slice(Math.max(0, i - context), i + context + 1).some((x) => x.kind !== "ctx"));
  const out: Row[] = [];
  let skipped = 0;
  all.forEach((r, i) => {
    if (keep[i]) {
      if (skipped) out.push({ kind: "gap", text: `${skipped} unchanged line${skipped > 1 ? "s" : ""}` });
      skipped = 0;
      out.push(r);
    } else skipped++;
  });
  if (skipped) out.push({ kind: "gap", text: `${skipped} unchanged line${skipped > 1 ? "s" : ""}` });
  return out;
}

export function diffStats(before: string, after: string) {
  let add = 0;
  let del = 0;
  for (const p of diffLines(before, after)) {
    const c = p.count ?? 0;
    if (p.added) add += c;
    else if (p.removed) del += c;
  }
  return { add, del };
}

export function DiffView({ before, after, className }: { before: string; after: string; className?: string }) {
  const r = React.useMemo(() => rows(before, after), [before, after]);
  if (before === after) return <div className="px-3 py-2 text-xs text-muted">No changes.</div>;
  return (
    <div className={cn("overflow-auto rounded-md border border-border bg-[#0b0b0e] font-mono text-[12px] leading-[18px]", className)}>
      <table className="w-full border-collapse">
        <tbody>
          {r.map((row, i) =>
            row.kind === "gap" ? (
              <tr key={i} className="bg-panel text-subtle">
                <td colSpan={3} className="px-3 py-0.5 text-[11px]">⋯ {row.text}</td>
              </tr>
            ) : (
              <tr key={i} className={row.kind === "add" ? "bg-accent/10" : row.kind === "del" ? "bg-danger/10" : ""}>
                <td className="w-10 select-none px-2 text-right text-subtle">{row.oldNo ?? ""}</td>
                <td className="w-10 select-none px-2 text-right text-subtle">{row.newNo ?? ""}</td>
                <td className="whitespace-pre px-2">
                  <span className={cn("mr-2 select-none", row.kind === "add" ? "text-accent" : row.kind === "del" ? "text-danger" : "text-subtle")}>
                    {row.kind === "add" ? "+" : row.kind === "del" ? "-" : " "}
                  </span>
                  {row.text.replace(/\t/g, "    ")}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
