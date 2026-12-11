import { unzipSync } from "fflate";
import { isPackageFile, readModulePath, readPackageName } from "../exec/package-files";
import type { ProjectFile } from "../types";

/**
 * Importing an existing Gno package into a project. The input is a flat list
 * of files with paths relative to what the user picked (a zip, a folder or
 * loose files). A project holds one package, so when the input contains
 * several packages the caller asks the user which one to import.
 */

export const IMPORT_LIMITS = { maxFiles: 200, maxBytes: 1_500_000 } as const;

export interface RawFile {
  path: string;
  bytes: Uint8Array;
}

export interface ImportCandidate {
  /** directory of the package inside the input ("" for the root) */
  dir: string;
  modulePath?: string;
  packageName?: string;
  files: ProjectFile[];
  /** files in that directory that are not part of a Gno package, or not text */
  skipped: string[];
  bytes: number;
}

export interface ImportScan {
  candidates: ImportCandidate[];
  /** a problem that stops the import (nothing usable, too large, ...) */
  error?: string;
}

const IGNORED_DIR = /(^|\/)(\.[^/]+|__MACOSX|node_modules)(\/|$)/;

function normalize(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/^\/+/, "");
}

/** Reads a .zip into raw files. Throws when the archive cannot be read. */
export function filesFromZip(zip: Uint8Array): RawFile[] {
  const entries = unzipSync(zip);
  return Object.entries(entries)
    .filter(([p]) => !p.endsWith("/"))
    .map(([path, bytes]) => ({ path: normalize(path), bytes }));
}

const decoder = () => new TextDecoder("utf-8", { fatal: true });

export function scanImport(raw: RawFile[]): ImportScan {
  const files = raw.map((f) => ({ ...f, path: normalize(f.path) })).filter((f) => f.path && !IGNORED_DIR.test(f.path));
  if (!files.length) return { candidates: [], error: "Nothing to import: no files were found." };

  const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
  const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);

  // A package directory holds a gnomod.toml (or legacy gno.mod); without any, the directories holding .gno files.
  let dirs = [...new Set(files.filter((f) => base(f.path) === "gnomod.toml" || base(f.path) === "gno.mod").map((f) => dirOf(f.path)))];
  if (!dirs.length) {
    dirs = [...new Set(files.filter((f) => f.path.endsWith(".gno") && !f.path.includes("/filetests/")).map((f) => dirOf(f.path)))];
  }
  if (!dirs.length) return { candidates: [], error: "No Gno package found: the selection has no gnomod.toml and no .gno files." };

  const candidates: ImportCandidate[] = dirs.sort().map((dir) => {
    const prefix = dir ? `${dir}/` : "";
    const inDir = files.filter((f) => f.path.startsWith(prefix) && (dir === "" ? true : f.path.length > prefix.length));
    const kept: ProjectFile[] = [];
    const skipped: string[] = [];
    let bytes = 0;
    for (const f of inDir) {
      const rel = f.path.slice(prefix.length);
      // Files of another package nested below this one belong to that package.
      if (dirs.some((d) => d !== dir && d.startsWith(prefix) && rel.startsWith(d.slice(prefix.length) + "/"))) continue;
      if (!isPackageFile(rel)) {
        skipped.push(rel);
        continue;
      }
      let content: string;
      try {
        content = decoder().decode(f.bytes);
      } catch {
        skipped.push(`${rel} (not UTF-8 text)`);
        continue;
      }
      kept.push({ path: rel, content });
      bytes += f.bytes.length;
    }
    kept.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { dir, modulePath: readModulePath(kept), packageName: readPackageName(kept), files: kept, skipped: skipped.sort(), bytes };
  });

  const usable = candidates.filter((c) => c.files.some((f) => f.path.endsWith(".gno")));
  if (!usable.length) return { candidates: [], error: "No Gno package found: the package directories hold no .gno files." };
  return { candidates: usable };
}

/** Why a candidate cannot be imported, if it cannot. */
export function candidateProblem(c: ImportCandidate): string | undefined {
  if (c.files.length > IMPORT_LIMITS.maxFiles) return `The package has ${c.files.length} files; the limit is ${IMPORT_LIMITS.maxFiles}.`;
  if (c.bytes > IMPORT_LIMITS.maxBytes) return `The package is ${(c.bytes / 1e6).toFixed(1)} MB; the limit is ${IMPORT_LIMITS.maxBytes / 1e6} MB.`;
  if (!c.packageName) return "No package clause found in the .gno files.";
  return undefined;
}
