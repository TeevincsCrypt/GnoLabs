import { describe, expect, it } from "vitest";
import { compareTests } from "@/lib/forge/pipeline";
import { deploymentFiles, feeFor, gnokeyCommand } from "@/lib/forge/deploy";
import { newProject } from "@/lib/forge/projects";
import { reportMarkdown } from "@/lib/forge/report";
import { typeFromEval } from "@/lib/gno/lens";
import { NETWORKS } from "@/lib/gno/networks";
import type { DevReport, TestCase } from "@/lib/types";

const t = (name: string, status: TestCase["status"]): TestCase => ({ name, status });

describe("compareTests", () => {
  it("classifies each test by its before and after status", () => {
    const before = [t("A", "fail"), t("B", "fail"), t("C", "pass"), t("D", "pass"), t("Gone", "pass")];
    const after = [t("A", "pass"), t("B", "fail"), t("C", "fail"), t("D", "pass"), t("New", "fail"), t("New2", "pass")];
    expect(compareTests(before, after)).toEqual({
      fixed: ["A"],
      stillFailing: ["B"],
      newlyFailing: ["C", "New"],
      stillPassing: 1,
      added: ["New", "New2"],
      removed: ["Gone"],
    });
  });

  it("handles missing runs", () => {
    expect(compareTests(undefined, [t("A", "pass")]).added).toEqual(["A"]);
    expect(compareTests([t("A", "pass")], undefined).removed).toEqual(["A"]);
  });
});

describe("feeFor", () => {
  it("uses the chain gas price with a 10% margin", () => {
    expect(feeFor(50_000_000, { gas: "1000", price: "1ugnot" })).toEqual({
      fee: 55_000,
      basis: "chain gas price 1ugnot per 1000 gas + 10% margin",
    });
  });

  it("refuses to guess when the gas price is unknown or not ugnot", () => {
    expect(feeFor(10_000_000, null)).toBeNull();
    expect(feeFor(10_000_000, { gas: "1000", price: "1foo" })).toBeNull();
    expect(feeFor(10_000_000, { gas: "0", price: "1ugnot" })).toBeNull();
  });
});

describe("newProject", () => {
  it("renames the package clause and module when the path's last element differs", () => {
    const p = newProject({ name: "My deal", templateId: "escrow", pkgPath: "gno.land/r/g1abc/mydeal", id: "p1" });
    const code = p.files.find((f) => f.path === "escrow.gno")!.content;
    const test = p.files.find((f) => f.path === "escrow_test.gno")!.content;
    const mod = p.files.find((f) => f.path === "gnomod.toml")!.content;
    expect(code).toMatch(/^package mydeal$/m);
    expect(test).toMatch(/^package mydeal$/m);
    expect(mod).toContain('module = "gno.land/r/g1abc/mydeal"');
  });

  it("keeps the template untouched when the name already matches", () => {
    const p = newProject({ name: "c", templateId: "counter", pkgPath: "gno.land/r/me/counter", id: "p2" });
    expect(p.files.find((f) => f.path === "counter.gno")!.content).toMatch(/^package counter$/m);
  });
});

describe("deployment helpers", () => {
  it("sends only package files, with the module set to the deploy path", () => {
    const files = deploymentFiles(
      [
        { path: "gnomod.toml", content: 'module = "gno.land/r/gnolabs/counter"\ngno = "0.9"\n' },
        { path: "counter.gno", content: "package counter\n" },
        { path: "notes.txt", content: "scratch" },
      ],
      "gno.land/r/g1abc/counter",
    );
    expect(files.map((f) => f.path).sort()).toEqual(["counter.gno", "gnomod.toml"]);
    expect(files.find((f) => f.path === "gnomod.toml")!.content).toContain('module = "gno.land/r/g1abc/counter"');
  });

  it("builds a gnokey command for the selected network", () => {
    const cmd = gnokeyCommand({ net: NETWORKS.onyx, pkgPath: "gno.land/r/g1abc/counter", gasWanted: 50_000_000, fee: 55_000 });
    expect(cmd).toContain("-chainid onyx-1");
    expect(cmd).toContain("-remote https://rpc.onyx.testnets.gno.land:443");
    expect(cmd).toContain("-gas-fee 55000ugnot");
    expect(cmd).toContain('-memo "Deployed with GnoLabs"');
    expect(cmd).not.toContain("-simulate");
  });
});

describe("typeFromEval", () => {
  it("extracts the type from qeval output", () => {
    expect(typeFromEval("(0 int)")).toBe("int");
    expect(typeFromEval('("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5" .uverse.address)')).toBe("address");
    expect(typeFromEval("(&(struct{...}) *gno.land/p/nt/avl/v0.Tree)")).toBe("*gno.land/p/nt/avl/v0.Tree");
  });
});

describe("reportMarkdown", () => {
  it("reports only recorded results", () => {
    const report: DevReport = {
      id: "r1",
      projectId: "p1",
      projectName: "escrow-demo",
      pkgPath: "gno.land/r/me/escrow",
      createdAt: Date.UTC(2026, 11, 8),
      steps: [{ id: "test", label: "Test", status: "failure", summary: "5 passed, 1 failed" }],
      test: {
        action: "test", status: "failure", exitCode: 1, durationMs: 1200, command: "gno test -v .",
        stdout: "", stderr: "", diagnostics: [], tests: [t("TestOnlyBuyerReleases", "fail"), { name: "TestOpenAndRelease", status: "pass", gas: 1405261 }],
      },
    };
    const md = reportMarkdown(report);
    expect(md).toContain("# Development report: escrow-demo");
    expect(md).toContain("| Test | ❌ failure | 5 passed, 1 failed |");
    expect(md).toContain("FAIL TestOnlyBuyerReleases");
    expect(md).toContain("PASS TestOpenAndRelease (1405261 gas)");
    expect(md).toContain("- Format: not run");
    expect(md).not.toMatch(/deploy(ed|ment) hash/i);
  });
});
