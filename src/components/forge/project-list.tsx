"use client";
import * as React from "react";
import Link from "next/link";
import { Code2, FolderGit2, Hammer, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteProject, listProjects } from "@/lib/store/db";
import { useStored } from "@/lib/store/hooks";
import { TEMPLATES } from "@/lib/templates/generated";
import { BRAND } from "@/lib/brand";
import { timeAgo } from "@/lib/utils";
import type { Project } from "@/lib/types";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { ConfirmDialog } from "../ui/dialog";
import { EmptyState } from "../ui/states";
import { LoadingBlock } from "../ui/spinner";
import { PageHeader } from "../ui/misc";
import { NewProjectDialog } from "./new-project";

export function ProjectList() {
  const { data: projects, loading } = useStored(listProjects, ["projects"], [] as Project[]);
  const [newOpen, setNewOpen] = React.useState(false);
  const [tpl, setTpl] = React.useState<string | undefined>();
  const [del, setDel] = React.useState<Project | null>(null);

  return (
    <div>
      <PageHeader
        icon={<Hammer />}
        title={BRAND.forge}
        description="Write, format, compile and test Gno packages with the real gno toolchain."
        actions={<Button variant="primary" onClick={() => { setTpl(undefined); setNewOpen(true); }}><Plus />New project</Button>}
      />
      <div className="space-y-8 p-6">
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-subtle">Projects</h2>
          {loading ? <LoadingBlock /> : !projects.length ? (
            <Card><EmptyState icon={<FolderGit2 />} title="No projects yet" description="Start from a template below or create a blank realm." action={<Button variant="primary" onClick={() => setNewOpen(true)}><Plus />New project</Button>} /></Card>
          ) : (
            <Card className="divide-y divide-border">
              {projects.map((p) => (
                <div key={p.id} className="group flex items-center gap-3 px-4 py-3 hover:bg-hover/30">
                  <Code2 className="size-4 text-accent" />
                  <Link href={`/forge/${p.id}`} className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium">{p.name}</div>
                    <div className="truncate font-mono text-[11px] text-subtle">{p.pkgPath}</div>
                  </Link>
                  {p.templateId && <Badge tone="outline" className="hidden sm:inline-flex">{p.templateId === "imported" ? "Imported" : TEMPLATES.find((t) => t.id === p.templateId)?.title ?? "Blank"}</Badge>}
                  <span className="hidden text-[11px] text-subtle sm:inline">{p.files.length} files · edited {timeAgo(p.updatedAt)}</span>
                  <Button asChild size="sm" variant="secondary"><Link href={`/forge/${p.id}`}>Open</Link></Button>
                  <Button size="icon" variant="ghost" aria-label={`Delete ${p.name}`} onClick={() => setDel(p)}><Trash2 /></Button>
                </div>
              ))}
            </Card>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-subtle">Templates</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {TEMPLATES.map((t) => (
              <Card key={t.id} className="flex flex-col p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium">{t.title}</span>
                  <Badge tone="outline">{t.difficulty}</Badge>
                </div>
                <p className="mt-1.5 flex-1 text-xs text-muted">{t.description}</p>
                <div className="mt-3 flex flex-wrap gap-1">{t.concepts.map((c) => <Badge key={c}>{c}</Badge>)}</div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-subtle">
                  <span>{t.files.length} files · includes tests</span>
                  <Button size="sm" variant="secondary" onClick={() => { setTpl(t.id); setNewOpen(true); }}>Use template</Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </div>
      <NewProjectDialog open={newOpen} onOpenChange={setNewOpen} initialTemplate={tpl} />
      <ConfirmDialog
        open={Boolean(del)}
        onOpenChange={(o) => !o && setDel(null)}
        title={`Delete “${del?.name}”?`}
        description="The project and its history are removed from this browser. This cannot be undone. Deployed packages are not affected."
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (del) await deleteProject(del.id);
          toast.success("Project deleted");
          setDel(null);
        }}
      />
    </div>
  );
}
