import "server-only";
import type { GnoNetwork } from "./networks";
import { vm, type AbciResult } from "./rpc";

/** Validated package path: gno.land/{r,p,e}/... with safe characters only. */
export const PKG_PATH_RE = /^gno\.land\/[rpe]\/[a-z0-9_][a-z0-9_.\-/]*$/i;

export function checkLensPath(p: string | null): string | null {
  if (!p) return null;
  const t = p.trim().replace(/^https?:\/\/[^/]+\//, "gno.land/").replace(/\/+$/, "");
  if (t.length > 256 || !PKG_PATH_RE.test(t) || t.includes("..")) return null;
  return t;
}

export interface DocFunc {
  type: string;
  name: string;
  crossing: boolean;
  signature: string;
  doc: string;
  params: { name: string; type: string }[];
  results: { name: string; type: string }[];
  file: string;
  line: string;
}

export interface DocValue {
  signature: string;
  const: boolean;
  values: { name: string; doc: string; type: string }[];
  doc: string;
  file: string;
  line: string;
}

export interface PkgDoc {
  package_path: string;
  package_line: string;
  package_doc: string;
  imports: string[] | null;
  values: DocValue[] | null;
  funcs: DocFunc[] | null;
  types: { name: string; signature: string; doc: string; file: string; line: string }[] | null;
}

export async function pkgDoc(net: GnoNetwork, pkgPath: string): Promise<PkgDoc | AbciResult> {
  const r = await vm.doc(net, pkgPath);
  if (!r.ok) return r;
  return JSON.parse(r.data) as PkgDoc;
}

export interface StateEntry {
  name: string;
  type: string;
  kind: "var" | "const";
  exported: boolean;
  file: string;
  line: number;
  doc?: string;
  value?: string;
  size?: string;
  error?: string;
}

const MAX_STATE_ENTRIES = 60;

/** "(0 int)" → "int"; "(\"g1…\" .uverse.address)" → "address". */
export function typeFromEval(out: string): string | undefined {
  const m = /\s([^\s()]+)\)\s*$/.exec(out.trim());
  return m ? m[1].replace(/^\.uverse\./, "") : undefined;
}

interface PkgJson {
  names: string[];
  values: { T?: { "@type"?: string } }[];
}

/**
 * Package-level state. Names come from vm/qpkg_json (every package-level
 * value, unlike vm/qdoc which omits some unexported declarations), values
 * and types from vm/qeval, and file/line/doc from vm/qdoc when available.
 * All queries are read-only. ALL realm state is publicly readable on-chain;
 * "exported" only says whether other code can reference it by name.
 */
export async function realmState(net: GnoNetwork, pkgPath: string): Promise<{ entries: StateEntry[]; truncated: boolean } | AbciResult> {
  const pj = await vm.pkgJson(net, pkgPath);
  if (!pj.ok) return pj;
  const parsed = JSON.parse(pj.data) as PkgJson;
  const names = parsed.names.filter((n, i) => {
    const t = parsed.values[i]?.T?.["@type"];
    return !n.includes(".") && n !== "_" && t !== "/gno.FuncType" && t !== "/gno.TypeType";
  });

  const doc = await pkgDoc(net, pkgPath).catch(() => null);
  const docByName = new Map<string, { group: DocValue; v: DocValue["values"][number] }>();
  if (doc && !("ok" in doc)) for (const g of doc.values ?? []) for (const v of g.values) docByName.set(v.name, { group: g, v });

  const truncated = names.length > MAX_STATE_ENTRIES;
  const entries: StateEntry[] = names.slice(0, MAX_STATE_ENTRIES).map((name) => {
    const d = docByName.get(name);
    return {
      name,
      type: d?.v.type || "",
      kind: d?.group.const ? "const" : "var",
      exported: /^[A-Z]/.test(name),
      file: d?.group.file ?? "",
      line: Number(d?.group.line) || 0,
      doc: d?.v.doc || d?.group.doc || undefined,
    };
  });
  await Promise.all(
    entries.map(async (e) => {
      const r = await vm.eval(net, pkgPath, e.name).catch((err: Error) => ({ ok: false, data: "", errorMessage: err.message }) as AbciResult);
      if (r.ok) {
        e.value = r.data;
        // Types declared in this package read as their local name (State, not gno.land/r/x/y.State).
        if (!e.type) e.type = (typeFromEval(r.data) ?? "").replace(`${pkgPath}.`, "");
      } else e.error = r.errorMessage;
      if (r.ok && /avl\/v0\.Tree/.test(r.data)) {
        const sz = await vm.eval(net, pkgPath, `${e.name}.Size()`).catch(() => null);
        if (sz?.ok) e.size = sz.data;
      }
    }),
  );
  return { entries, truncated };
}
