"use client";
import * as React from "react";
import { FileCode2, FilePlus2 } from "lucide-react";
import type { ProjectFile } from "@/lib/types";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Notice } from "../ui/states";
import { DiffView, diffStats } from "./diff-view";
import { cn } from "@/lib/utils";

export interface Proposal {
  title: string;
  summary: string;
  notes: string[];
  files: ProjectFile[];
  rejected?: { path: string; reason: string }[];
  source: string; // e.g. "AI · llama-3.3-70b-versatile" or "gno fmt"
}

/**
 * Shows proposed file changes as diffs. Nothing is written until the developer
 * selects files and clicks Apply.
 */
export function ReviewDialog({
  proposal, current, onClose, onApply,
}: {
  proposal: Proposal | null;
  current: ProjectFile[];
  onClose: () => void;
  onApply: (files: ProjectFile[]) => void;
}) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [focus, setFocus] = React.useState<string>("");
  const changed = React.useMemo(
    () => (proposal?.files ?? []).filter((f) => current.find((c) => c.path === f.path)?.content !== f.content),
    [proposal, current],
  );
  React.useEffect(() => {
    setSelected(new Set(changed.map((f) => f.path)));
    setFocus(changed[0]?.path ?? "");
  }, [changed]);

  const before = (p: string) => current.find((c) => c.path === p)?.content ?? "";
  const focused = changed.find((f) => f.path === focus);

  return (
    <Dialog open={Boolean(proposal)} onOpenChange={(o) => !o && onClose()}>
      {proposal && (
        <DialogContent wide title={proposal.title} description={<>Proposed by {proposal.source}. Review each change; only selected files are written.</>}>
          {proposal.summary && <p className="mb-3 text-[13px] text-fg">{proposal.summary}</p>}
          {proposal.notes.length > 0 && (
            <Notice tone="warning" className="mb-3">
              <ul className="list-disc space-y-0.5 pl-4">{proposal.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            </Notice>
          )}
          {proposal.rejected && proposal.rejected.length > 0 && (
            <Notice tone="danger" className="mb-3">
              Discarded {proposal.rejected.length} invalid file proposal(s): {proposal.rejected.map((r) => `${r.path} (${r.reason})`).join(", ")}
            </Notice>
          )}
          {changed.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted">The proposal does not change any file.</div>
          ) : (
            <div className="grid gap-3 md:grid-cols-[220px_1fr]">
              <div className="space-y-1">
                {changed.map((f) => {
                  const isNew = !current.some((c) => c.path === f.path);
                  const s = diffStats(before(f.path), f.content);
                  return (
                    <label
                      key={f.path}
                      className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-xs", focus === f.path ? "border-border-strong bg-hover" : "border-transparent hover:bg-hover/50")}
                      onClick={() => setFocus(f.path)}
                    >
                      <input
                        type="checkbox"
                        className="accent-[var(--color-accent)]"
                        checked={selected.has(f.path)}
                        onChange={(e) => {
                          const n = new Set(selected);
                          if (e.target.checked) n.add(f.path);
                          else n.delete(f.path);
                          setSelected(n);
                        }}
                      />
                      {isNew ? <FilePlus2 className="size-3.5 text-success" /> : <FileCode2 className="size-3.5 text-muted" />}
                      <span className="min-w-0 flex-1 truncate font-mono">{f.path}</span>
                      <span className="font-mono text-[10px] text-success">+{s.add}</span>
                      <span className="font-mono text-[10px] text-danger">-{s.del}</span>
                    </label>
                  );
                })}
              </div>
              <div className="min-w-0">
                {focused && (
                  <>
                    <div className="mb-1.5 flex items-center gap-2 text-xs">
                      <span className="font-mono">{focused.path}</span>
                      {!current.some((c) => c.path === focused.path) && <Badge tone="success">new file</Badge>}
                    </div>
                    <DiffView before={before(focused.path)} after={focused.content} className="max-h-[52vh]" />
                  </>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <span className="mr-auto text-[11px] text-subtle">A snapshot is saved before applying, so you can restore it from History.</span>
            <Button variant="ghost" onClick={onClose}>Discard</Button>
            <Button variant="primary" disabled={selected.size === 0} onClick={() => onApply(changed.filter((f) => selected.has(f.path)))}>
              Apply {selected.size} file{selected.size === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
