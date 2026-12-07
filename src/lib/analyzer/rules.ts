import type { SecurityFinding, Severity } from "../types";
import { lineAt, type FuncDecl, type ParsedFile } from "./scanner";

/**
 * Static rules. Each one is a deterministic pattern check grounded in the
 * official Gno security guide (docs/resources/gno-security-guide.md in
 * gnolang/gno). They are heuristics over syntax, not proofs: a finding means
 * "review this", and the absence of findings is not an audit.
 */
export interface RuleContext {
  files: ParsedFile[];
  pkgPath?: string;
  isRealm: boolean;
  packageVars: Set<string>;
}

export type RuleHit = Omit<SecurityFinding, "id" | "ruleId" | "title" | "source" | "reference" | "severity"> & { severity?: Severity };

export interface Rule {
  id: string;
  title: string;
  severity: Severity;
  reference: string;
  run(ctx: RuleContext, report: (f: RuleHit) => void): void;
}

const GUIDE = "Gno security guide";

function realmParam(fn: FuncDecl): string | undefined {
  const first = fn.params[0];
  if (first && first.type === "realm") return first.names[0] ?? "_";
  return undefined;
}

function isTestFile(path: string) {
  return path.endsWith("_test.gno") || path.endsWith("_filetest.gno");
}

function snippetAt(file: ParsedFile, line: number): string {
  return file.source.split("\n")[line - 1]?.trim() ?? "";
}

function lineOfBodyMatch(file: ParsedFile, fn: FuncDecl, index: number): number {
  return lineAt(file.lineStarts, fn.bodyStart + index);
}

function importAlias(file: ParsedFile, path: string): string | undefined {
  const imp = file.imports.find((i) => i.path === path);
  if (!imp) return undefined;
  return imp.alias ?? path.split("/").pop();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const RULES: Rule[] = [
  {
    id: "GS001",
    title: "unsafe caller lookup inside a crossing function",
    severity: "high",
    reference: `${GUIDE} §5.8`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        const alias = importAlias(file, "chain/runtime/unsafe");
        if (!alias) continue;
        const re = new RegExp(`\\b${escapeRe(alias)}\\.(PreviousRealm|CurrentRealm|OriginCaller)\\s*\\(`, "g");
        for (const fn of file.funcs) {
          if (!realmParam(fn)) continue;
          for (const m of fn.body.matchAll(re)) {
            const line = lineOfBodyMatch(file, fn, m.index!);
            report({
              file: file.path,
              line,
              snippet: snippetAt(file, line),
              description: `${fn.name} receives \`cur realm\` but identifies the caller with \`${alias}.${m[1]}()\`.`,
              explanation:
                m[1] === "OriginCaller"
                  ? "OriginCaller is the account that signed the transaction, not the realm that called you. A malicious realm the user interacts with can call into yours and act with the user's identity."
                  : "The unsafe realm lookups skip the IsCurrent() frame verification that makes cur.Previous() safe, and ignore the capability the runtime passed in.",
              remediation:
                "Guard with `if !cur.IsCurrent() { panic(\"spoofed realm\") }` and use `cur.Previous().Address()` for the caller. Remove the chain/runtime/unsafe import if nothing else needs it.",
            });
          }
        }
      }
    },
  },
  {
    id: "GS002",
    title: "payment accepted without a user-call guard",
    severity: "high",
    reference: `${GUIDE} §5.5`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        const alias = importAlias(file, "chain/runtime/unsafe");
        if (!alias) continue;
        const runtimeAlias = importAlias(file, "chain/runtime");
        for (const fn of file.funcs) {
          const m = new RegExp(`\\b${escapeRe(alias)}\\.OriginSend\\s*\\(`).exec(fn.body);
          if (!m) continue;
          const guarded =
            /\.IsUserCall\s*\(\s*\)/.test(fn.body) ||
            (runtimeAlias && new RegExp(`\\b${escapeRe(runtimeAlias)}\\.AssertOriginCall\\s*\\(`).test(fn.body));
          if (guarded) continue;
          const usesIsUser = /\.IsUser\s*\(\s*\)/.test(fn.body);
          const line = lineOfBodyMatch(file, fn, m.index);
          report({
            file: file.path,
            line,
            snippet: snippetAt(file, line),
            description: `${fn.name} trusts \`OriginSend()\` without checking that the caller is a direct user call${usesIsUser ? " (it uses IsUser(), which also accepts MsgRun)" : ""}.`,
            explanation:
              "OriginSend reports the coins attached to the whole transaction. A MsgRun script or an intermediary realm can consume that envelope before calling you, so your function may credit a payment it never received.",
            remediation:
              "Before reading OriginSend, require `cur.Previous().IsUserCall()` (or call `runtime.AssertOriginCall()`), and check the realm's actual balance where it matters.",
          });
        }
      }
    },
  },
  {
    id: "GS003",
    title: "exported function returns a pointer to internal state",
    severity: "high",
    reference: `${GUIDE} §5.1`,
    run(ctx, report) {
      if (!ctx.isRealm) return;
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          if (!fn.exported || fn.receiver) continue;
          if (!/(^|[\s(,])(\*|map\[|\[\])/.test(fn.results)) continue;
          for (const m of fn.body.matchAll(/\breturn\s+([A-Za-z_]\w*)\s*(?:[,}\n;])/g)) {
            const name = m[1];
            if (!ctx.packageVars.has(name)) continue;
            const line = lineOfBodyMatch(file, fn, m.index!);
            report({
              file: file.path,
              line,
              snippet: snippetAt(file, line),
              description: `${fn.name} returns the package variable \`${name}\` through a pointer, map or slice type (${fn.results}).`,
              explanation:
                "Callers receive an alias of your realm's state. Readonly taint blocks direct field writes, but any method with a mutating body (for example avl.Tree.Set) still commits under your realm's authority via borrow rule #2.",
              remediation: "Return values or copies (or a read-only view) instead of the stored pointer, map or slice.",
            });
          }
        }
      }
    },
  },
  {
    id: "GS004",
    title: "exported mutable package variable",
    severity: "high",
    reference: `${GUIDE} §5.1a`,
    run(ctx, report) {
      if (!ctx.isRealm) return;
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const v of file.vars) {
          if (!v.exported) continue;
          const t = `${v.type ?? ""} ${v.init ?? ""}`;
          const mutable = /(\*avl\.Tree|avl\.NewTree\(|^\s*\*|map\[|\[\]|make\(|&[A-Z])/.test(t);
          if (!mutable) continue;
          report({
            file: file.path,
            line: v.line,
            snippet: snippetAt(file, v.line),
            description: `\`${v.name}\` is exported and holds mutable state (${(v.type || v.init || "").trim()}).`,
            explanation:
              "Any realm can reach an exported variable. Even with unexported fields, its exported mutating methods (such as avl.Tree.Set/Remove) run under your realm's storage authority, so other code can rewrite your state.",
            remediation: "Unexport the variable and expose read-only accessors that return copies.",
          });
        }
      }
    },
  },
  {
    id: "GS005",
    title: "realm value stored in persistent state",
    severity: "high",
    reference: `${GUIDE} §5.7`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const v of file.vars) {
          if (v.type === "realm" || /^\[\]realm$|^map\[.*\]realm$/.test(v.type ?? "")) {
            report({
              file: file.path,
              line: v.line,
              snippet: snippetAt(file, v.line),
              description: `Package variable \`${v.name}\` has type ${v.type}.`,
              explanation:
                "Realm values are ephemeral and tied to a call frame. Persisting one panics at transaction finalization: `cannot persist realm value`.",
              remediation: "Store `Address()` or `PkgPath()` (plain strings) instead of the realm value.",
            });
          }
        }
        for (const t of file.types) {
          const m = /\n\s*\w+(?:\s*,\s*\w+)*\s+realm\s*(\n|$|\/\/)/.exec(t.body);
          if (m) {
            const line = t.line + t.body.slice(0, m.index + 1).split("\n").length - 1;
            report({
              file: file.path,
              line,
              snippet: snippetAt(file, line),
              description: `Struct type \`${t.name}\` has a field of type realm.`,
              explanation: "Storing a struct with a realm field in package state panics at finalization: realm values cannot be persisted.",
              remediation: "Replace the field with the realm's address or package path.",
            });
          }
        }
        for (const fn of file.funcs) {
          const rp = realmParam(fn);
          if (!rp || rp === "_") continue;
          const re = new RegExp(`\\b([A-Za-z_]\\w*)\\s*=\\s*${escapeRe(rp)}(\\.Previous\\(\\))?\\s*(\\n|;|$)`, "g");
          for (const m of fn.body.matchAll(re)) {
            if (!ctx.packageVars.has(m[1])) continue;
            const line = lineOfBodyMatch(file, fn, m.index!);
            report({
              file: file.path,
              line,
              snippet: snippetAt(file, line),
              description: `${fn.name} assigns a realm value to the package variable \`${m[1]}\`.`,
              explanation: "Realm values cannot be persisted; the transaction will panic when it finalizes.",
              remediation: `Store \`${rp}${m[2] ?? ""}.Address()\` instead.`,
            });
          }
        }
      }
    },
  },
  {
    id: "GS006",
    title: "caller identity without an IsCurrent() guard",
    severity: "low",
    reference: `${GUIDE} §5.6, §9`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          const rp = realmParam(fn);
          if (!rp || rp === "_" || fn.name === "init") continue;
          const prev = new RegExp(`\\b${escapeRe(rp)}\\.Previous\\s*\\(`).exec(fn.body);
          if (!prev) continue;
          if (new RegExp(`\\b${escapeRe(rp)}\\.IsCurrent\\s*\\(`).test(fn.body)) continue;
          const line = lineOfBodyMatch(file, fn, prev.index);
          report({
            file: file.path,
            line,
            snippet: snippetAt(file, line),
            description: `${fn.name} reads \`${rp}.Previous()\` without first checking \`${rp}.IsCurrent()\`.`,
            explanation:
              "The security guide's reference pattern verifies the realm capability with IsCurrent() before trusting Previous(). Without it, a helper that receives a forwarded realm value can misattribute the caller.",
            remediation: `Add \`if !${rp}.IsCurrent() { panic("spoofed realm") }\` at the top of ${fn.name}.`,
          });
        }
      }
    },
  },
  {
    id: "GS007",
    title: "state mutation from a non-crossing exported function",
    severity: "high",
    reference: `${GUIDE} §5.6; interrealm spec §4.1`,
    run(ctx, report) {
      if (!ctx.isRealm) return;
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          if (!fn.exported || fn.receiver || realmParam(fn) || fn.name === "Render") continue;
          const mutation = findMutation(fn.body, ctx.packageVars);
          if (!mutation) continue;
          const takesAddress = fn.params.some((p) => p.type === "address");
          const line = lineOfBodyMatch(file, fn, mutation.index);
          report({
            file: file.path,
            line,
            snippet: snippetAt(file, line),
            description: `${fn.name} has no \`cur realm\` parameter but modifies package state (\`${mutation.target}\`)${takesAddress ? " and takes an address parameter as identity" : ""}.`,
            explanation:
              "Other realms can call a non-crossing exported function; borrow rule #1 runs its body with your realm's storage authority, so the write commits. Without `cur realm` there is no unforgeable caller identity" +
              (takesAddress ? ", and an address parameter is attacker-controlled (designation forgery)." : "."),
            remediation:
              "Make it a crossing function (`func " + fn.name + "(cur realm, ...)`), guard with `cur.IsCurrent()`, and derive the caller from `cur.Previous().Address()`.",
          });
        }
      }
    },
  },
  {
    id: "GS008",
    title: "caller-supplied callback invoked under realm authority",
    severity: "medium",
    reference: `${GUIDE} §5.3`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          if (!fn.exported) continue;
          for (const p of fn.params) {
            if (!/^func\s*\(/.test(p.type)) continue;
            for (const name of p.names) {
              const m = new RegExp(`\\b${escapeRe(name)}\\s*\\(`).exec(fn.body);
              if (!m) continue;
              const line = lineOfBodyMatch(file, fn, m.index);
              report({
                file: file.path,
                line,
                snippet: snippetAt(file, line),
                description: `${fn.name} calls its function parameter \`${name}\`.`,
                explanation:
                  "A callback supplied by another realm runs while your realm holds storage authority; its body can call back into your mutators as if it were you.",
                remediation: "Avoid invoking caller callbacks, or type the parameter with a type declared in your own realm so foreign functions cannot be passed.",
              });
            }
          }
        }
      }
    },
  },
  {
    id: "GS009",
    title: "insecure test fixture imported",
    severity: "critical",
    reference: `${GUIDE} §8`,
    run(ctx, report) {
      for (const file of ctx.files) {
        for (const imp of file.imports) {
          if (!imp.path.startsWith("gno.land/r/tests/")) continue;
          report({
            file: file.path,
            line: imp.line,
            snippet: snippetAt(file, imp.line),
            description: `Imports the test realm ${imp.path}.`,
            explanation: "Realms under gno.land/r/tests/ are deliberately insecure fixtures for the VM test suite.",
            remediation: "Remove the import and depend on a production package.",
            severity: isTestFile(file.path) ? "low" : "critical",
          });
        }
      }
    },
  },
  {
    id: "GS010",
    title: "coins sent without caller authorization",
    severity: "high",
    reference: `${GUIDE} §8`,
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          if (!fn.exported) continue;
          const send = /\.SendCoins\s*\(/.exec(fn.body);
          if (!send) continue;
          const rp = realmParam(fn);
          const authz =
            (rp && rp !== "_" && new RegExp(`\\b${escapeRe(rp)}\\.Previous\\s*\\(`).test(fn.body)) ||
            /\b(must\w*|assert\w*|require\w*|only\w*)\s*\(/i.test(fn.body) ||
            /\bpanic\s*\(/.test(fn.body);
          if (authz) continue;
          const line = lineOfBodyMatch(file, fn, send.index);
          report({
            file: file.path,
            line,
            snippet: snippetAt(file, line),
            description: `${fn.name} moves coins without any visible caller check.`,
            explanation: "If this path is reachable by anyone, anyone can drain the coins it controls.",
            remediation: "Identify the caller with cur.Previous().Address() and check it against the account entitled to the funds before SendCoins.",
          });
        }
      }
    },
  },
  {
    id: "GS011",
    title: "user input stored without a size limit",
    severity: "low",
    reference: "Storage deposit and gas considerations",
    run(ctx, report) {
      if (!ctx.isRealm) return;
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const fn of file.funcs) {
          if (!fn.exported || !realmParam(fn)) continue;
          const strParams = fn.params.filter((p) => p.type === "string" || p.type === "[]string").flatMap((p) => p.names);
          if (!strParams.length) continue;
          // Only writes that store data count; removals do not grow storage.
          const mutation = findMutation(fn.body, ctx.packageVars, { storesOnly: true });
          if (!mutation) continue;
          const unchecked = strParams.filter((n) => {
            const name = escapeRe(n);
            if (!new RegExp(`\\b${name}\\b`).test(fn.body)) return false;
            if (new RegExp(`len\\s*\\(\\s*${name}\\s*\\)`).test(fn.body)) return false;
            // Passed to a validation helper such as mustValidName(name) or checkInput(x, name).
            const helper = new RegExp(`\\b\\w*(valid|check|must|assert|require|sanitize)\\w*\\s*\\([^)]*\\b${name}\\b`, "i");
            return !helper.test(fn.body);
          });
          if (!unchecked.length) continue;
          const line = fn.line;
          report({
            file: file.path,
            line,
            snippet: snippetAt(file, line),
            description: `${fn.name} stores state but never checks the length of: ${unchecked.join(", ")}.`,
            explanation:
              "Unbounded strings let one caller grow your realm's storage (and the storage deposit) and make Render or iteration expensive for everyone.",
            remediation: "Validate lengths (and allowed characters) before storing user input.",
          });
        }
      }
    },
  },
  {
    id: "GS012",
    title: "Render iterates an entire collection",
    severity: "info",
    reference: "Gas and query limits",
    run(ctx, report) {
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        const render = file.funcs.find((f) => f.name === "Render" && !f.receiver);
        if (!render) continue;
        const m = /\.(Reverse)?Iterate\s*\(\s*""\s*,\s*""\s*,/.exec(render.body);
        if (!m) continue;
        // a callback that can stop early (returns something other than false) is bounded
        const cb = render.body.slice(m.index);
        if (/return\s+(true|[^f\s][^\n]*>=|\w+\s*>=)/.test(cb)) continue;
        const line = lineOfBodyMatch(file, render, m.index);
        report({
          file: file.path,
          line,
          snippet: snippetAt(file, line),
          description: "Render walks the whole collection on every query.",
          explanation: "As the collection grows, rendering costs more and can exceed the node's query limits, making the realm page fail to load.",
          remediation: "Paginate (IterateByOffset, or a page parameter in the Render path) and cap the number of items shown.",
        });
      }
    },
  },
  {
    id: "GS013",
    title: "pure package imports a realm",
    severity: "high",
    reference: "Interrealm spec §1 (package categories)",
    run(ctx, report) {
      if (ctx.isRealm || !ctx.pkgPath?.startsWith("gno.land/p/")) return;
      for (const file of ctx.files) {
        if (isTestFile(file.path)) continue;
        for (const imp of file.imports) {
          if (!/^gno\.land\/[re]\//.test(imp.path)) continue;
          report({
            file: file.path,
            line: imp.line,
            snippet: snippetAt(file, imp.line),
            description: `The pure package imports ${imp.path}.`,
            explanation: "Pure packages (/p/) may not import realm (/r/) or ephemeral (/e/) packages; the chain rejects the deployment.",
            remediation: "Move the code that needs the realm into a realm, or pass the data in as parameters.",
          });
        }
      }
    },
  },
];

/** Finds the first write to package state inside a function body. */
export function findMutation(
  body: string,
  packageVars: Set<string>,
  opts: { storesOnly?: boolean } = {},
): { index: number; target: string } | null {
  const patterns: RegExp[] = [
    // x = ..., x += ..., x++ / x--   (but not :=, ==)
    /(?<![\w.])([A-Za-z_]\w*)\s*(?:\[[^\]\n]*\])?(?:\.[A-Za-z_]\w*)*\s*(?:[+\-*/%|&^]?=(?!=)|\+\+|--)/g,
    // x.Set(...), x.Append(...), and (unless storesOnly) x.Remove(...)
    opts.storesOnly
      ? /(?<![\w.])([A-Za-z_]\w*)\.(Set|Append|Push|Insert)\s*\(/g
      : /(?<![\w.])([A-Za-z_]\w*)\.(Set|Remove|Append|Delete|Push|Insert)\s*\(/g,
    // delete(x, ...)
    ...(opts.storesOnly ? [] : [/\bdelete\s*\(\s*([A-Za-z_]\w*)/g]),
  ];
  let best: { index: number; target: string } | null = null;
  for (const re of patterns) {
    for (const m of body.matchAll(re)) {
      const name = m[1];
      if (!packageVars.has(name)) continue;
      // skip ":=" declarations that shadow
      const after = body.slice(m.index! + m[0].length - 2, m.index! + m[0].length);
      if (after.includes(":=")) continue;
      if (!best || m.index! < best.index) best = { index: m.index!, target: name };
    }
  }
  return best;
}
