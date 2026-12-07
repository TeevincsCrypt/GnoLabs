import type { Diagnostic, ProjectFile } from "../types";
import { parseFile } from "../analyzer/scanner";
import { isPackageFile, readModulePath } from "../exec/package-files";
import { checkPkgPath } from "./pkgpath";
import { GNO_STDLIBS, GNO_TEST_STDLIBS } from "./stdlibs";
import { ONYX_GENESIS_PACKAGES } from "./onyx-packages.generated";

/**
 * Structural validation that runs before the toolchain: project layout,
 * gnomod.toml, package names and imports. These checks mirror rules the gno
 * toolchain and the chain enforce, so problems surface with clear messages
 * even when no toolchain is available. They do not replace `gno lint`.
 */
export function validateProject(files: ProjectFile[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const add = (d: Omit<Diagnostic, "source">) => out.push({ ...d, source: "validator" });

  const mod = files.find((f) => f.path === "gnomod.toml");
  if (!mod) {
    add({ file: "gnomod.toml", line: 1, severity: "error", message: "Missing gnomod.toml at the project root.", code: "missingGnomod" });
    return out;
  }
  const modulePath = readModulePath(files);
  if (!modulePath) {
    add({ file: "gnomod.toml", line: 1, severity: "error", message: 'gnomod.toml has no `module = "..."` line.', code: "missingModule" });
  }
  const gnoVersion = /^\s*gno\s*=\s*"([^"]+)"/m.exec(mod.content)?.[1];
  if (!gnoVersion) {
    add({ file: "gnomod.toml", line: 1, severity: "warning", message: 'gnomod.toml should declare `gno = "0.9"`.', code: "missingGnoVersion" });
  } else if (gnoVersion !== "0.9") {
    add({ file: "gnomod.toml", line: lineOf(mod.content, "gno"), severity: "error", message: `Unsupported gno version "${gnoVersion}"; only "0.9" is supported.`, code: "gnoVersion" });
  }
  if (/^\s*\[\[replace\]\]/m.test(mod.content)) {
    add({ file: "gnomod.toml", line: lineOf(mod.content, "[[replace]]"), severity: "warning", message: "Modules with replace directives cannot be deployed (addpkg rejects development packages).", code: "replaceDirective" });
  }

  const pathCheck = modulePath ? checkPkgPath(modulePath) : undefined;
  if (modulePath && pathCheck && !pathCheck.ok) {
    for (const e of pathCheck.errors) add({ file: "gnomod.toml", line: lineOf(mod.content, "module"), severity: "error", message: e, code: "pkgPath" });
  }

  const outside = files.filter((f) => !isPackageFile(f.path));
  for (const f of outside) {
    add({
      file: f.path, line: 1, severity: "info", code: "notInPackage",
      message: "Not part of the package: only root-level .gno/.toml/.md files and filetests/*_filetest.gno are compiled and deployed.",
    });
  }

  const gnoFiles = files.filter((f) => isPackageFile(f.path) && f.path.endsWith(".gno") && !f.path.startsWith("filetests/"));
  if (gnoFiles.length === 0) {
    add({ file: "gnomod.toml", line: 1, severity: "error", message: "The package has no .gno source files.", code: "noSources" });
    return out;
  }

  const expectedName = pathCheck?.name;
  const isRealm = modulePath?.startsWith("gno.land/r/") ?? true;
  let hasRender = false;
  const declared = new Map<string, string>();
  for (const f of gnoFiles) {
    const p = parseFile(f.path, f.content);
    const isTest = f.path.endsWith("_test.gno");
    if (!p.packageName) {
      add({ file: f.path, line: 1, severity: "error", message: "Missing package clause.", code: "noPackage" });
      continue;
    }
    declared.set(f.path, p.packageName);
    if (expectedName && p.packageName !== expectedName) {
      add({
        file: f.path, line: lineOf(f.content, "package"), severity: "error", code: "packageNameMismatch",
        message: `package ${p.packageName} does not match the last path element "${expectedName}" of ${modulePath}.`,
      });
    }
    if (!isTest && p.funcs.some((fn) => fn.name === "Render" && !fn.receiver)) hasRender = true;
    for (const imp of p.imports) {
      const issue = checkImport(imp.path, isTest, isRealm);
      if (issue) add({ file: f.path, line: imp.line, severity: issue.severity, message: issue.message, code: issue.code });
    }
  }

  for (const f of files.filter((x) => x.path.startsWith("filetests/") && x.path.endsWith("_filetest.gno"))) {
    const p = parseFile(f.path, f.content);
    if (p.packageName && p.packageName !== "main" && !/^\/\/ PKGPATH:/m.test(f.content)) {
      add({ file: f.path, line: 1, severity: "warning", message: "Filetests normally declare package main (or set // PKGPATH:).", code: "filetestPackage" });
    }
  }

  if (isRealm && !hasRender) {
    add({
      file: gnoFiles[0].path, line: 1, severity: "info", code: "noRender",
      message: "No Render(path string) string function: gnoweb and GnoLens will have no page to show for this realm.",
    });
  }
  if (!files.some((f) => f.path.endsWith("_test.gno"))) {
    add({ file: gnoFiles[0].path, line: 1, severity: "warning", code: "noTests", message: "No *_test.gno files: the Test step has nothing to run." });
  }
  return out;
}

function checkImport(
  path: string,
  isTest: boolean,
  isRealm: boolean,
): { severity: Diagnostic["severity"]; message: string; code: string } | null {
  if (path === "std") {
    return { severity: "error", code: "legacyStd", message: 'The "std" package was split up: use "chain", "chain/banker", "chain/runtime" or "chain/runtime/unsafe".' };
  }
  if (!path.includes(".")) {
    if (GNO_STDLIBS.has(path)) return null;
    if (GNO_TEST_STDLIBS.has(path)) {
      return isTest ? null : { severity: "error", code: "testOnlyImport", message: `"${path}" is only available in tests.` };
    }
    return { severity: "error", code: "unknownStdlib", message: `"${path}" is not a Gno standard library package.` };
  }
  if (!path.startsWith("gno.land/")) {
    return { severity: "error", code: "foreignImport", message: `Imports must be Gno packages (gno.land/...): "${path}".` };
  }
  if (!isRealm && /^gno\.land\/[re]\//.test(path)) {
    return { severity: "error", code: "pureImportsRealm", message: "Pure packages (/p/) cannot import realms (/r/) or ephemeral packages (/e/)." };
  }
  if (!ONYX_GENESIS_PACKAGES.includes(path)) {
    return {
      severity: "info", code: "notInGenesis",
      message: `${path} is not in the Onyx genesis package set. It must already be deployed on the target network, or deployment will fail.`,
    };
  }
  return null;
}

function lineOf(content: string, needle: string): number {
  const idx = content.indexOf(needle);
  return idx === -1 ? 1 : content.slice(0, idx).split("\n").length;
}
