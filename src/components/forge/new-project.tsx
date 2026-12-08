"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { TEMPLATES } from "@/lib/templates/generated";
import { BLANK_TEMPLATE_ID, newProject, slugName } from "@/lib/forge/projects";
import { checkPkgPath } from "@/lib/gno/pkgpath";
import { saveProject, addSnapshot, uid } from "@/lib/store/db";
import { useWallet } from "../providers/wallet";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { Badge } from "../ui/badge";
import { cn } from "@/lib/utils";

export function NewProjectDialog({ open, onOpenChange, initialTemplate }: { open: boolean; onOpenChange: (o: boolean) => void; initialTemplate?: string }) {
  const router = useRouter();
  const wallet = useWallet();
  const [templateId, setTemplateId] = React.useState(initialTemplate ?? "counter");
  const [name, setName] = React.useState("");
  const [pkgPath, setPkgPath] = React.useState("");
  const [pathEdited, setPathEdited] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setTemplateId(initialTemplate ?? "counter");
      setName("");
      setPathEdited(false);
    }
  }, [open, initialTemplate]);

  const namespace = wallet.address ?? "myname";
  React.useEffect(() => {
    if (pathEdited) return;
    const base = slugName(name || (TEMPLATES.find((t) => t.id === templateId)?.packageName ?? "myrealm"));
    setPkgPath(`gno.land/r/${namespace}/${base}`);
  }, [name, templateId, namespace, pathEdited]);

  const check = checkPkgPath(pkgPath);
  const create = async () => {
    if (!check.ok) return;
    const p = newProject({ id: uid("p_"), name: name || check.name!, templateId, pkgPath });
    await saveProject(p);
    await addSnapshot(p.id, "Created", p.files);
    onOpenChange(false);
    router.push(`/forge/${p.id}`);
  };

  const options = [{ id: BLANK_TEMPLATE_ID, title: "Blank realm", description: "A minimal realm with one crossing function, a Render view and a test.", difficulty: "Beginner", concepts: ["starter"] }, ...TEMPLATES];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title="New project" description="Projects are stored in this browser (IndexedDB). Templates are verified with gno lint and gno test.">
        <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {options.map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() => setTemplateId(t.id)}
                className={cn("rounded-md border p-3 text-left transition-colors cursor-pointer", templateId === t.id ? "border-accent/60 bg-accent-muted/30" : "border-border hover:border-border-strong hover:bg-hover/40")}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium">{t.title}</span>
                  <Badge tone="outline">{t.difficulty}</Badge>
                </div>
                <p className="mt-1 text-[11.5px] leading-snug text-muted">{t.description}</p>
                <div className="mt-2 flex flex-wrap gap-1">{t.concepts.slice(0, 3).map((c) => <Badge key={c}>{c}</Badge>)}</div>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pname">Project name</Label>
              <Input id="pname" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="My escrow" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ppath">Package path (gnomod.toml module)</Label>
              <Input id="ppath" value={pkgPath} onChange={(e) => { setPkgPath(e.target.value.trim()); setPathEdited(true); }} className="font-mono text-[12px]" />
              {!check.ok ? <p className="text-[11px] text-danger">{check.errors[0]}</p> : (
                <p className="text-[11px] text-subtle">{wallet.address ? "Uses your address namespace, where anyone can deploy without registering a name." : "Connect Adena to use your address namespace. You can change the path when deploying."}</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!check.ok}><FilePlus2 />Create project</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
