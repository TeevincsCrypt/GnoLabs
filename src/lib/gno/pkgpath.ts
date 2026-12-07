/**
 * Package path rules, from gnovm/pkg/gnolang (mempackage.go) and the
 * namespace docs (docs/resources/users-and-teams.md).
 */

const ADDRESS_RE = /^g1[02-9ac-hj-np-z]{38}$/;
// Realm / pure package paths: gno.land/{r,p}/<namespace>/<name>[/...]
const PKGPATH_RE = /^gno\.land\/[rp]\/[a-z0-9_]+(\/[a-z0-9_]+)*$/;
const PKGNAME_RE = /^[a-z][a-z0-9_]*$/;

export function isAddress(s: string): boolean {
  return ADDRESS_RE.test(s);
}

export function isPackageName(s: string): boolean {
  return PKGNAME_RE.test(s);
}

export interface PkgPathCheck {
  ok: boolean;
  kind?: "realm" | "pure";
  namespace?: string;
  name?: string;
  errors: string[];
}

export function checkPkgPath(path: string): PkgPathCheck {
  const errors: string[] = [];
  const p = path.trim();
  if (!p) return { ok: false, errors: ["Package path is empty."] };
  if (!PKGPATH_RE.test(p)) {
    errors.push(
      "Expected gno.land/r/<namespace>/<name> or gno.land/p/<namespace>/<name>, lowercase letters, digits and underscores only.",
    );
    return { ok: false, errors };
  }
  const parts = p.split("/");
  const kind = parts[1] === "r" ? "realm" : "pure";
  const namespace = parts[2];
  const name = parts[parts.length - 1];
  if (parts.length < 4) errors.push("Path needs a namespace and a package name.");
  if (!isPackageName(name)) errors.push(`Last path element "${name}" is not a valid package name.`);
  return { ok: errors.length === 0, kind, namespace, name, errors };
}

/** Paths a given address can deploy to without a registered name. */
export function addressNamespacePath(address: string, name: string, kind: "r" | "p" = "r"): string {
  return `gno.land/${kind}/${address}/${name}`;
}

/** Address namespaces allow permissionless deployment (users-and-teams.md). */
export function canDeployUnder(path: string, address: string): { ok: boolean; reason?: string } {
  const c = checkPkgPath(path);
  if (!c.ok) return { ok: false, reason: c.errors[0] };
  if (c.namespace === address) return { ok: true };
  return {
    ok: false,
    reason:
      `Namespace "${c.namespace}" is not your address. Username namespaces need a registered name; ` +
      `deploy under gno.land/${c.kind === "realm" ? "r" : "p"}/${address}/... instead.`,
  };
}
