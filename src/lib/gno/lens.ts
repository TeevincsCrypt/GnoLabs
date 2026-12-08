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

/**
 * Package-level state: declarations from vm/qdoc, values from vm/qeval. Both
 * queries are read-only. Note that ALL realm state is publicly readable
 * on-chain; "exported" only says whether other code can access it by name.
 */
export async function realmState(net: GnoNetwork, pkgPath: string): Promise<{ entries: StateEntry[]; truncated: boolean } | AbciResult> {
  const doc = await pkgDoc(net, pkgPath);
  if ("ok" in doc) return doc;
  const entries: StateEntry[] = [];
  for (const group of doc.values ?? []) {
    for (const v of group.values) {
      entries.push({
        name: v.name,
        type: v.type || group.signature.replace(/^(var|const)\s+/, ""),
        kind: group.const ? "const" : "var",
        exported: /^[A-Z]/.test(v.name),
        file: group.file,
        line: Number(group.line) || 0,
        doc: v.doc || group.doc || undefined,
      });
    }
  }
  const truncated = entries.length > MAX_STATE_ENTRIES;
  const shown = entries.filter((e) => e.name !== "_").slice(0, MAX_STATE_ENTRIES);
  await Promise.all(
    shown.map(async (e) => {
      const r = await vm.eval(net, pkgPath, e.name).catch((err: Error) => ({ ok: false, data: "", errorMessage: err.message }) as AbciResult);
      if (r.ok) e.value = r.data;
      else e.error = r.errorMessage;
      if (r.ok && /avl\/v0\.Tree/.test(r.data)) {
        const s = await vm.eval(net, pkgPath, `${e.name}.Size()`).catch(() => null);
        if (s?.ok) e.size = s.data;
      }
    }),
  );
  return { entries: shown, truncated };
}
