"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileArchive, FilePlus2, FolderOpen, Files, LayoutTemplate, Upload } from "lucide-react";
import { TEMPLATES } from "@/lib/templates/generated";
import { BLANK_TEMPLATE_ID, importedProject, newProject, slugName } from "@/lib/forge/projects";
import { candidateProblem, filesFromZip, scanImport, type ImportCandidate, type ImportScan, type RawFile } from "@/lib/forge/import";
import { checkPkgPath } from "@/lib/gno/pkgpath";
import { saveProject, addSnapshot, uid } from "@/lib/store/db";
import { useWallet } from "../providers/wallet";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { Badge } from "../ui/badge";
import { Select } from "../ui/select";
import { Notice } from "../ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { cn } from "@/lib/utils";

type Mode = "template" | "import";

export function NewProjectDialog({ open, onOpenChange, initialTemplate }: { open: boolean; onOpenChange: (o: boolean) => void; initialTemplate?: string }) {
  const router = useRouter();
  const wallet = useWallet();
  const [mode, setMode] = React.useState<Mode>("template");
  const [templateId, setTemplateId] = React.useState(initialTemplate ?? "counter");
  const [name, setName] = React.useState("");
  const [pkgPath, setPkgPath] = React.useState("");
  const [pathEdited, setPathEdited] = React.useState(false);
  const [scan, setScan] = React.useState<(ImportScan & { source: string }) | null>(null);
  const [pick, setPick] = React.useState(0);
  const [reading, setReading] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setMode("template");
      setTemplateId(initialTemplate ?? "counter");
      setName("");
      setPathEdited(false);
      setScan(null);
      setPick(0);
    }
  }, [open, initialTemplate]);

  const candidate: ImportCandidate | undefined = scan?.candidates[pick];
  const namespace = wallet.address ?? "myname";
  React.useEffect(() => {
    if (pathEdited) return;
    if (mode === "import") {
      if (!candidate) return setPkgPath("");
      // Keep the package's kind (realm or pure) and name; use the developer's namespace.
      const kind = candidate.modulePath?.startsWith("gno.land/p/") ? "p" : "r";
      setPkgPath(`gno.land/${kind}/${namespace}/${candidate.packageName ?? slugName(name || "imported")}`);
      return;
    }
    const base = slugName(name || (TEMPLATES.find((t) => t.id === templateId)?.packageName ?? "myrealm"));
    setPkgPath(`gno.land/r/${namespace}/${base}`);
  }, [name, templateId, namespace, pathEdited, mode, candidate]);

  const check = checkPkgPath(pkgPath);
  const importProblem = mode === "import" ? (scan?.error ?? (candidate ? candidateProblem(candidate) : "Choose a .zip, a folder or files to import.")) : undefined;
  // The last path element must equal the package clause; imported code is not rewritten to make it so.
  const nameMismatch = mode === "import" && candidate?.packageName && check.ok && check.name !== candidate.packageName;
  const canCreate = check.ok && !importProblem && !nameMismatch;

  const create = async () => {
    if (!canCreate) return;
    const p =
      mode === "import" && candidate
        ? importedProject({ id: uid("p_"), name: name || candidate.packageName || check.name!, pkgPath, files: candidate.files })
        : newProject({ id: uid("p_"), name: name || check.name!, templateId, pkgPath });
    await saveProject(p);
    await addSnapshot(p.id, mode === "import" ? `Imported from ${scan?.source ?? "files"}` : "Created", p.files);
    onOpenChange(false);
    router.push(`/forge/${p.id}`);
  };

  const readSelection = async (list: FileList | null, source: string) => {
    if (!list || !list.length) return;
    setReading(true);
    setPathEdited(false);
    setPick(0);
    try {
      const all = Array.from(list);
      let raw: RawFile[];
      if (all.length === 1 && all[0].name.toLowerCase().endsWith(".zip")) {
        raw = filesFromZip(new Uint8Array(await all[0].arrayBuffer()));
        source = all[0].name;
      } else {
        raw = await Promise.all(
          all.map(async (f) => ({ path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
        );
      }
      setScan({ ...scanImport(raw), source });
    } catch (e) {
      setScan({ candidates: [], error: `Could not read the selection: ${(e as Error).message}`, source });
    } finally {
      setReading(false);
    }
  };

  const options = [{ id: BLANK_TEMPLATE_ID, title: "Blank realm", description: "A minimal realm with one crossing function, a Render view and a test.", difficulty: "Beginner", concepts: ["starter"] }, ...TEMPLATES];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title="New project" description="Projects are stored in this browser (IndexedDB). Start from a verified template or import a package you already have.">
        <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="space-y-4">
          <Tabs value={mode} onValueChange={(v) => { setMode(v as Mode); setPathEdited(false); }}>
            <TabsList className="-mx-5 -mt-2 mb-4 px-5">
              <TabsTrigger value="template"><LayoutTemplate />Template</TabsTrigger>
              <TabsTrigger value="import"><Upload />Import your project</TabsTrigger>
            </TabsList>
            <TabsContent value="template">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {options.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setTemplateId(t.id)}
                    className={cn("rounded-md border p-3 text-left transition-colors cursor-pointer", templateId === t.id ? "border-accent/60 bg-accent-muted" : "border-border hover:border-border-strong hover:bg-hover/40")}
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
            </TabsContent>
            <TabsContent value="import">
              <ImportPicker reading={reading} onFiles={readSelection} />
              {scan && <ImportSummary scan={scan} pick={pick} onPick={(i) => { setPick(i); setPathEdited(false); }} />}
            </TabsContent>
          </Tabs>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pname">Project name</Label>
              <Input id="pname" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={mode === "import" ? candidate?.packageName ?? "My realm" : "My escrow"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ppath">Package path (gnomod.toml module)</Label>
              <Input id="ppath" value={pkgPath} onChange={(e) => { setPkgPath(e.target.value.trim()); setPathEdited(true); }} className="font-mono text-[12px]" />
              {!check.ok && pkgPath ? <p className="text-[11px] text-danger">{check.errors[0]}</p> : nameMismatch ? (
                <p className="text-[11px] text-danger">The last path element must be <span className="font-mono">{candidate?.packageName}</span>, the package name declared in the code.</p>
              ) : (
                <p className="text-[11px] text-subtle">{wallet.address ? "Uses your address namespace, where anyone can deploy without registering a name." : "Connect Adena to use your address namespace. You can change the path when deploying."}</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!canCreate}>{mode === "import" ? <><Upload />Import project</> : <><FilePlus2 />Create project</>}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportPicker({ reading, onFiles }: { reading: boolean; onFiles: (l: FileList | null, source: string) => void }) {
  const zip = React.useRef<HTMLInputElement>(null);
  const folder = React.useRef<HTMLInputElement>(null);
  const files = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  React.useEffect(() => {
    // Not in React's typings; lets the input pick a whole directory.
    folder.current?.setAttribute("webkitdirectory", "");
  }, []);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files, "dropped files"); }}
      className={cn("rounded-lg border border-dashed p-4 text-center transition-colors", over ? "border-accent bg-accent-muted" : "border-border-strong")}
    >
      <p className="text-[13px] font-medium">Bring your own Gno package</p>
      <p className="mx-auto mt-1 max-w-md text-[11.5px] text-muted">
        A .zip, a folder or the files themselves: <span className="font-mono">gnomod.toml</span>, <span className="font-mono">.gno</span> sources and tests. Your code is imported as it is; only the module line in gnomod.toml follows the path below. Nothing is uploaded.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => zip.current?.click()}><FileArchive />.zip</Button>
        <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => folder.current?.click()}><FolderOpen />Folder</Button>
        <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => files.current?.click()}><Files />Files</Button>
      </div>
      <p className="mt-2 text-[11px] text-subtle">{reading ? "Reading…" : "or drop a .zip or files here"}</p>
      <input ref={zip} type="file" accept=".zip,application/zip" className="hidden" data-testid="import-zip" onChange={(e) => { onFiles(e.target.files, "zip"); e.target.value = ""; }} />
      <input ref={folder} type="file" multiple className="hidden" data-testid="import-folder" onChange={(e) => { onFiles(e.target.files, "folder"); e.target.value = ""; }} />
      <input ref={files} type="file" multiple accept=".gno,.toml,.md,.mod" className="hidden" data-testid="import-files" onChange={(e) => { onFiles(e.target.files, "files"); e.target.value = ""; }} />
    </div>
  );
}

function ImportSummary({ scan, pick, onPick }: { scan: ImportScan & { source: string }; pick: number; onPick: (i: number) => void }) {
  if (scan.error) return <Notice tone="danger" className="mt-3">{scan.error}</Notice>;
  const c = scan.candidates[pick];
  const problem = c ? candidateProblem(c) : undefined;
  return (
    <div className="mt-3 space-y-2 rounded-md border border-border p-3 text-[12px]" data-testid="import-summary">
      {scan.candidates.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">{scan.candidates.length} packages found. Import:</span>
          <Select
            value={String(pick)}
            onValueChange={(v) => onPick(Number(v))}
            options={scan.candidates.map((x, i) => ({ value: String(i), label: <span className="font-mono">{x.dir || "(top level)"}{x.packageName ? ` · ${x.packageName}` : ""}</span> }))}
            className="w-72"
          />
        </div>
      )}
      {c && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">package {c.packageName ?? "?"}</span>
            <Badge tone="outline">{c.files.length} files</Badge>
            <Badge tone="outline">{(c.bytes / 1000).toFixed(1)} kB</Badge>
            {c.modulePath && <span className="text-muted">was <span className="font-mono">{c.modulePath}</span></span>}
          </div>
          <div className="flex flex-wrap gap-1">{c.files.map((f) => <Badge key={f.path} className="font-mono">{f.path}</Badge>)}</div>
          {c.skipped.length > 0 && (
            <details className="text-[11px] text-muted">
              <summary className="cursor-pointer">{c.skipped.length} file{c.skipped.length === 1 ? "" : "s"} left out (not part of a Gno package)</summary>
              <div className="mt-1 font-mono">{c.skipped.slice(0, 50).join(", ")}{c.skipped.length > 50 ? " …" : ""}</div>
            </details>
          )}
          {problem && <Notice tone="danger">{problem}</Notice>}
        </>
      )}
    </div>
  );
}
