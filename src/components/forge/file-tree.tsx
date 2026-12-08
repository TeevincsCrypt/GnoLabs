"use client";
import * as React from "react";
import { ChevronDown, ChevronRight, FilePlus, FileText, FileCode2, Folder, FolderOpen, FolderPlus, MoreHorizontal, Pencil, Settings2, Trash2, FlaskConical } from "lucide-react";
import { isPackageFile } from "@/lib/exec/package-files";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "../ui/dropdown";
import { Tip } from "../ui/tooltip";

interface Node {
  name: string;
  path: string;
  dir: boolean;
  children: Node[];
}

function buildTree(paths: string[], folders: string[]): Node {
  const root: Node = { name: "", path: "", dir: true, children: [] };
  const ensureDir = (parts: string[]): Node => {
    let cur = root;
    let acc = "";
    for (const p of parts) {
      acc = acc ? `${acc}/${p}` : p;
      let next = cur.children.find((c) => c.dir && c.name === p);
      if (!next) {
        next = { name: p, path: acc, dir: true, children: [] };
        cur.children.push(next);
      }
      cur = next;
    }
    return cur;
  };
  for (const f of folders) ensureDir(f.split("/"));
  for (const p of paths) {
    const parts = p.split("/");
    const dir = ensureDir(parts.slice(0, -1));
    dir.children.push({ name: parts[parts.length - 1], path: p, dir: false, children: [] });
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    n.children.forEach(sort);
  };
  sort(root);
  return root;
}

function FileIcon({ name }: { name: string }) {
  if (name.endsWith("_test.gno") || name.endsWith("_filetest.gno")) return <FlaskConical className="size-3.5 text-info" />;
  if (name.endsWith(".gno")) return <FileCode2 className="size-3.5 text-accent" />;
  if (name.endsWith(".toml")) return <Settings2 className="size-3.5 text-warning" />;
  return <FileText className="size-3.5 text-muted" />;
}

export function FileTree({
  paths, folders, active, dirty, problemCounts, onOpen, onNewFile, onNewFolder, onRename, onDelete,
}: {
  paths: string[];
  folders: string[];
  active?: string;
  dirty: Set<string>;
  problemCounts: Map<string, number>;
  onOpen: (p: string) => void;
  onNewFile: (dir: string) => void;
  onNewFolder: (dir: string) => void;
  onRename: (p: string, dir: boolean) => void;
  onDelete: (p: string, dir: boolean) => void;
}) {
  const tree = React.useMemo(() => buildTree(paths, folders), [paths, folders]);
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());

  const render = (n: Node, depth: number): React.ReactNode =>
    n.children.map((c) => {
      const isCollapsed = collapsed.has(c.path);
      const excluded = !c.dir && !isPackageFile(c.path);
      const problems = problemCounts.get(c.path) ?? 0;
      return (
        <React.Fragment key={c.path}>
          <div
            className={cn(
              "group flex h-[26px] cursor-pointer items-center gap-1 pr-1 text-[13px]",
              active === c.path ? "bg-hover text-fg" : "text-muted hover:bg-hover/50 hover:text-fg",
            )}
            style={{ paddingLeft: 8 + depth * 12 }}
            onClick={() => {
              if (c.dir) {
                setCollapsed((s) => {
                  const n2 = new Set(s);
                  if (n2.has(c.path)) n2.delete(c.path);
                  else n2.add(c.path);
                  return n2;
                });
              } else onOpen(c.path);
            }}
            role="treeitem"
            aria-selected={active === c.path}
            aria-expanded={c.dir ? !isCollapsed : undefined}
          >
            {c.dir ? (
              <>
                {isCollapsed ? <ChevronRight className="size-3 shrink-0" /> : <ChevronDown className="size-3 shrink-0" />}
                {isCollapsed ? <Folder className="size-3.5 shrink-0 text-muted" /> : <FolderOpen className="size-3.5 shrink-0 text-muted" />}
              </>
            ) : (
              <>
                <span className="w-3 shrink-0" />
                <FileIcon name={c.name} />
              </>
            )}
            <span className={cn("ml-1 truncate", excluded && "line-through decoration-subtle/60 opacity-60", problems > 0 && "text-danger")}>{c.name}</span>
            {excluded && (
              <Tip content="Not part of the Gno package: gno and addpkg only read root-level .gno/.toml/.md files and filetests/*_filetest.gno.">
                <span className="text-[10px] text-subtle">ignored</span>
              </Tip>
            )}
            <span className="ml-auto flex items-center gap-1">
              {problems > 0 && <span className="rounded bg-danger-muted px-1 text-[10px] text-danger">{problems}</span>}
              {dirty.has(c.path) && <span className="size-1.5 rounded-full bg-fg/70" title="Unsaved changes" />}
              <Dropdown>
                <DropdownTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" onClick={(e) => e.stopPropagation()} aria-label={`Actions for ${c.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownTrigger>
                <DropdownContent onClick={(e) => e.stopPropagation()}>
                  {c.dir && (
                    <>
                      <DropdownItem onSelect={() => onNewFile(c.path)}><FilePlus />New file here</DropdownItem>
                      <DropdownItem onSelect={() => onNewFolder(c.path)}><FolderPlus />New folder here</DropdownItem>
                    </>
                  )}
                  <DropdownItem onSelect={() => onRename(c.path, c.dir)}><Pencil />Rename</DropdownItem>
                  <DropdownItem danger onSelect={() => onDelete(c.path, c.dir)}><Trash2 className="!text-danger" />Delete</DropdownItem>
                </DropdownContent>
              </Dropdown>
            </span>
          </div>
          {c.dir && !isCollapsed && render(c, depth + 1)}
        </React.Fragment>
      );
    });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border pl-3 pr-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-subtle">Explorer</span>
        <div className="flex">
          <Tip content="New file"><Button variant="ghost" size="icon-sm" onClick={() => onNewFile("")} aria-label="New file"><FilePlus /></Button></Tip>
          <Tip content="New folder"><Button variant="ghost" size="icon-sm" onClick={() => onNewFolder("")} aria-label="New folder"><FolderPlus /></Button></Tip>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1" role="tree">
        {render(tree, 0)}
      </div>
    </div>
  );
}
