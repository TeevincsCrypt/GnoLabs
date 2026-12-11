import { TEMPLATES } from "../templates/generated";
import { setModulePath } from "../exec/package-files";
import { checkPkgPath } from "../gno/pkgpath";
import type { BuildRecord, ExecResult, Project, ProjectFile } from "../types";

export const BLANK_TEMPLATE_ID = "blank";
export const IMPORTED_TEMPLATE_ID = "imported";

/** A minimal valid realm. Verified to pass `gno lint` and `gno test`. */
function blankFiles(pkgPath: string, name: string): ProjectFile[] {
  return [
    { path: "gnomod.toml", content: `module = "${pkgPath}"\ngno = "0.9"\n` },
    {
      path: `${name}.gno`,
      content: `package ${name}

var greeting = "Hello, Gno.land!"

// SetGreeting updates the greeting. It is a crossing function: the
// transaction caller is cur.Previous().
func SetGreeting(cur realm, s string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	if len(s) == 0 || len(s) > 140 {
		panic("greeting must be 1-140 bytes")
	}
	greeting = s
}

// Greeting returns the current greeting.
func Greeting() string {
	return greeting
}

// Render returns a Markdown view for gnoweb.
func Render(_ string) string {
	return "# " + greeting + "\\n"
}
`,
    },
    {
      path: `${name}_test.gno`,
      content: `package ${name}

import "testing"

func TestSetGreeting(cur realm, t *testing.T) {
	SetGreeting(cross(cur), "gm")
	if got := Greeting(); got != "gm" {
		t.Fatalf("got %q, want %q", got, "gm")
	}
}
`,
    },
    { path: "README.md", content: `# ${name}\n\nA new Gno realm created with GnoLabs.\n` },
  ];
}

export function slugName(input: string): string {
  const s = input.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").replace(/^[0-9_]+/, "");
  return s.slice(0, 32) || "myrealm";
}

export function newProject(opts: { name: string; templateId: string; pkgPath: string; id: string }): Project {
  const now = Date.now();
  const check = checkPkgPath(opts.pkgPath);
  const pkgName = check.name ?? slugName(opts.name);
  let files: ProjectFile[];
  const tpl = TEMPLATES.find((t) => t.id === opts.templateId);
  if (tpl) {
    files = tpl.files.map((f) => ({ path: f.path, content: f.content }));
    if (pkgName !== tpl.packageName) {
      // The package name must equal the last path element: rename the package clause.
      files = files.map((f) =>
        f.path.endsWith(".gno") ? { ...f, content: f.content.replace(new RegExp(`^package ${tpl.packageName}\\b`, "m"), `package ${pkgName}`) } : f,
      );
    }
    files = files.map((f) => (f.path === "gnomod.toml" ? { ...f, content: setModulePath(f.content, opts.pkgPath) } : f));
  } else {
    files = blankFiles(opts.pkgPath, pkgName);
  }
  return {
    id: opts.id,
    name: opts.name.trim() || pkgName,
    templateId: opts.templateId,
    pkgPath: opts.pkgPath,
    files,
    folders: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * A project from imported files. The code is kept as it was; only
 * gnomod.toml's module line is set to the chosen path (or a gnomod.toml is
 * added when the import had none).
 */
export function importedProject(opts: { id: string; name: string; pkgPath: string; files: ProjectFile[] }): Project {
  const now = Date.now();
  const hasMod = opts.files.some((f) => f.path === "gnomod.toml");
  const files = hasMod
    ? opts.files.map((f) => (f.path === "gnomod.toml" ? { ...f, content: setModulePath(f.content, opts.pkgPath) } : f))
    : [{ path: "gnomod.toml", content: `module = "${opts.pkgPath}"\ngno = "0.9"\n` }, ...opts.files];
  return {
    id: opts.id,
    name: opts.name.trim() || (checkPkgPath(opts.pkgPath).name ?? "imported"),
    templateId: IMPORTED_TEMPLATE_ID,
    pkgPath: opts.pkgPath,
    files,
    folders: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function buildRecord(project: Project, r: ExecResult, id: string): BuildRecord {
  return {
    id,
    projectId: project.id,
    projectName: project.name,
    action: r.action,
    status: r.status,
    createdAt: Date.now(),
    durationMs: r.durationMs,
    passed: r.tests?.filter((t) => t.status === "pass").length,
    failed: r.tests?.filter((t) => t.status === "fail").length,
    errors: r.diagnostics.filter((d) => d.severity === "error").length,
  };
}

export function languageFor(path: string): string {
  if (path.endsWith(".gno")) return "go";
  if (path.endsWith(".toml")) return "ini";
  if (path.endsWith(".md")) return "markdown";
  if (path.endsWith(".json")) return "json";
  return "plaintext";
}

/** Valid relative file path for the explorer (no traversal, no absolute paths). */
export function checkNewPath(path: string, existing: string[]): string | null {
  const p = path.trim();
  if (!p) return "Name is required.";
  if (p.startsWith("/") || p.split("/").some((s) => s === "" || s === "." || s === "..")) return "Invalid path.";
  if (!/^[\w.\-/]+$/.test(p)) return "Use letters, digits, '.', '-', '_' and '/'.";
  if (existing.includes(p)) return "A file with this name already exists.";
  if (p.length > 200) return "Path is too long.";
  return null;
}
