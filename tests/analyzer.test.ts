import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyzer";
import { parseFile } from "@/lib/analyzer/scanner";
import { TEMPLATES } from "@/lib/templates/generated";

describe("scanner", () => {
  it("ignores code in comments and strings", () => {
    const f = parseFile(
      "a.gno",
      `package a

// func Fake(cur realm) {}
var s = "func Hidden() {}"

func Real(cur realm, n int, a, b string) (int, error) {
\treturn 0, nil
}
`,
    );
    expect(f.packageName).toBe("a");
    expect(f.funcs.map((x) => x.name)).toEqual(["Real"]);
    expect(f.funcs[0].params).toEqual([
      { names: ["cur"], type: "realm" },
      { names: ["n"], type: "int" },
      { names: ["a", "b"], type: "string" },
    ]);
    expect(f.funcs[0].line).toBe(6);
    expect(f.vars[0]).toMatchObject({ name: "s", init: '"func Hidden() {}"' });
  });

  it("parses grouped imports with aliases and grouped vars", () => {
    const f = parseFile(
      "b.gno",
      `package b

import (
\t"chain"
\tu "chain/runtime/unsafe"
)

var (
\tTree = avl.NewTree()
\tcount int
)
`,
    );
    expect(f.imports).toEqual([
      { path: "chain", alias: undefined, line: 4 },
      { path: "chain/runtime/unsafe", alias: "u", line: 5 },
    ]);
    expect(f.vars.map((v) => [v.name, v.line, v.exported])).toEqual([
      ["Tree", 9, true],
      ["count", 10, false],
    ]);
  });
});

describe("templates", () => {
  for (const t of TEMPLATES) {
    it(`${t.id} has no medium-or-worse static findings`, () => {
      const r = analyze(t.files, t.modulePath);
      const serious = r.findings.filter((f) => ["critical", "high", "medium"].includes(f.severity));
      expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    });
  }
});

const VULNERABLE = `package vuln

import (
\t"chain"
\t"chain/banker"
\t"chain/runtime/unsafe"

\t"gno.land/p/nt/avl/v0"
\t"gno.land/r/tests/vm/test20"
)

var (
\tBalances = avl.NewTree()
\towners   = avl.NewTree()
\tlast     realm
\tdeposits int64
)

func Deposit(cur realm) {
\tif !cur.Previous().IsUser() {
\t\tpanic("users only")
\t}
\tsent := unsafe.OriginSend()
\tdeposits += sent.AmountOf("ugnot")
}

func Claim(cur realm, name string) {
\towner := unsafe.PreviousRealm().Address()
\towners.Set(name, owner)
}

func SetOwner(addr address, name string) {
\towners.Set(name, addr)
}

func Owners() *avl.Tree {
\treturn owners
}

func Remember(cur realm) {
\tlast = cur
}

func Hook(cur realm, fn func()) {
\tfn()
}

func Withdraw(cur realm, to address) {
\tbanker.NewBanker(banker.BankerTypeRealmSend, cur).SendCoins(cur.Address(), to, chain.Coins{})
}

func Render(_ string) string {
\tout := ""
\towners.Iterate("", "", func(k string, v any) bool {
\t\tout += k
\t\treturn false
\t})
\t_ = test20.Foo
\treturn out
}
`;

describe("rules on a vulnerable realm", () => {
  const r = analyze([{ path: "vuln.gno", content: VULNERABLE }], "gno.land/r/demo/vuln");
  const ids = new Set(r.findings.map((f) => f.ruleId));
  const expected = ["GS001", "GS002", "GS003", "GS004", "GS005", "GS007", "GS008", "GS009", "GS010", "GS011", "GS012"];
  for (const id of expected) {
    it(`reports ${id}`, () => {
      expect(ids.has(id), r.findings.map((f) => `${f.ruleId}@${f.line}`).join(" ")).toBe(true);
    });
  }

  it("points at the right lines", () => {
    const at = (id: string) => r.findings.filter((f) => f.ruleId === id).map((f) => f.line);
    expect(at("GS001")).toEqual([28]);
    expect(at("GS002")).toEqual([23]);
    expect(at("GS003")).toEqual([37]);
    expect(at("GS004")).toEqual([13]);
    expect(at("GS007")).toEqual([33]);
    expect(at("GS009")).toEqual([9]);
  });

  it("orders findings by severity", () => {
    expect(r.findings[0].severity).toBe("critical");
  });
});

import { validateProject } from "@/lib/gno/validate";

describe("validator", () => {
  for (const t of TEMPLATES) {
    it(`${t.id} validates without errors`, () => {
      const errs = validateProject(t.files).filter((d) => d.severity !== "info");
      expect(errs).toEqual([]);
    });
  }
  it("catches structural errors", () => {
    const d = validateProject([
      { path: "gnomod.toml", content: 'module = "gno.land/r/demo/app"\ngno = "0.9"\n' },
      { path: "main.gno", content: 'package other\n\nimport (\n\t"std"\n\t"fmt"\n\t"github.com/x/y"\n)\n' },
      { path: "notes/todo.txt", content: "x" },
    ]);
    const codes = d.map((x) => x.code);
    expect(codes).toEqual(
      expect.arrayContaining(["packageNameMismatch", "legacyStd", "testOnlyImport", "foreignImport", "notInPackage", "noRender", "noTests"]),
    );
  });
});
