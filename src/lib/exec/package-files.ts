import type { ProjectFile } from "../types";

/**
 * Mirrors gnovm/pkg/gnolang/mempackage.go (ReadMemPackage): a package is the
 * flat set of root-level files with a .gno, .toml or .md extension (plus
 * LICENSE files), and *_filetest.gno files inside a filetests/ subdirectory.
 * Everything else is ignored by `gnokey maketx addpkg`.
 */
const GOOD_NAMES = new Set(["license", "license.txt", "licence", "licence.txt", "gno.mod"]);
const GOOD_EXTS = [".gno", ".toml", ".md"];

export function isPackageFile(path: string): boolean {
  const parts = path.split("/");
  if (parts.length === 1) {
    const name = parts[0];
    if (name.startsWith(".")) return false;
    if (name.endsWith(".gen.go")) return false;
    return GOOD_EXTS.some((e) => name.endsWith(e)) || GOOD_NAMES.has(name.toLowerCase());
  }
  return parts.length === 2 && parts[0] === "filetests" && parts[1].endsWith("_filetest.gno");
}

export function packageFiles(files: ProjectFile[]): ProjectFile[] {
  return files.filter((f) => isPackageFile(f.path));
}

export function readModulePath(files: ProjectFile[]): string | undefined {
  const mod = files.find((f) => f.path === "gnomod.toml");
  if (!mod) return undefined;
  return /^\s*module\s*=\s*"([^"]+)"/m.exec(mod.content)?.[1];
}

export function setModulePath(content: string, pkgPath: string): string {
  if (/^\s*module\s*=\s*"[^"]*"/m.test(content)) {
    return content.replace(/^(\s*module\s*=\s*)"[^"]*"/m, `$1"${pkgPath}"`);
  }
  return `module = "${pkgPath}"\n` + content;
}

/** The package name declared by the first non-test .gno file. */
export function readPackageName(files: ProjectFile[]): string | undefined {
  for (const f of files) {
    if (!f.path.endsWith(".gno") || f.path.includes("/") || f.path.endsWith("_test.gno")) continue;
    const m = /^\s*package\s+([A-Za-z_][A-Za-z0-9_]*)/m.exec(stripComments(f.content));
    if (m) return m[1];
  }
  return undefined;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}
