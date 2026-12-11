import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { candidateProblem, filesFromZip, scanImport, type RawFile } from "@/lib/forge/import";
import { importedProject } from "@/lib/forge/projects";

const f = (path: string, text: string): RawFile => ({ path, bytes: strToU8(text) });
const MOD = 'module = "gno.land/r/alice/poll"\ngno = "0.9"\n';
const SRC = "package poll\n\nfunc Render(_ string) string { return \"poll\" }\n";

describe("project import", () => {
  it("imports a zipped package and drops what is not part of it", () => {
    const zip = zipSync({
      "poll/gnomod.toml": strToU8(MOD),
      "poll/poll.gno": strToU8(SRC),
      "poll/poll_test.gno": strToU8("package poll\n"),
      "poll/README.md": strToU8("# poll\n"),
      "poll/notes.txt": strToU8("todo"),
      "poll/.git/HEAD": strToU8("ref"),
      "__MACOSX/poll/._poll.gno": strToU8("x"),
    });
    const scan = scanImport(filesFromZip(zip));
    expect(scan.error).toBeUndefined();
    expect(scan.candidates).toHaveLength(1);
    const c = scan.candidates[0];
    expect(c.dir).toBe("poll");
    expect(c.modulePath).toBe("gno.land/r/alice/poll");
    expect(c.packageName).toBe("poll");
    expect(c.files.map((x) => x.path)).toEqual(["README.md", "gnomod.toml", "poll.gno", "poll_test.gno"]);
    expect(c.skipped).toEqual(["notes.txt"]);
    expect(candidateProblem(c)).toBeUndefined();
  });

  it("lists every package when a repository holds several", () => {
    const scan = scanImport([
      f("repo/p/mathx/gnomod.toml", 'module = "gno.land/p/alice/mathx"\n'),
      f("repo/p/mathx/mathx.gno", "package mathx\n"),
      f("repo/r/poll/gnomod.toml", MOD),
      f("repo/r/poll/poll.gno", SRC),
    ]);
    expect(scan.candidates.map((c) => [c.dir, c.packageName])).toEqual([["repo/p/mathx", "mathx"], ["repo/r/poll", "poll"]]);
  });

  it("keeps a nested package's files out of its parent", () => {
    const scan = scanImport([f("gnomod.toml", MOD), f("poll.gno", SRC), f("sub/gnomod.toml", 'module = "gno.land/p/a/sub"\n'), f("sub/sub.gno", "package sub\n")]);
    expect(scan.candidates.find((c) => c.dir === "")?.files.map((x) => x.path)).toEqual(["gnomod.toml", "poll.gno"]);
  });

  it("accepts loose .gno files without a gnomod.toml", () => {
    const scan = scanImport([f("poll.gno", SRC)]);
    expect(scan.candidates[0].packageName).toBe("poll");
    const p = importedProject({ id: "p1", name: "", pkgPath: "gno.land/r/g1abc/poll", files: scan.candidates[0].files });
    expect(p.files[0]).toEqual({ path: "gnomod.toml", content: 'module = "gno.land/r/g1abc/poll"\ngno = "0.9"\n' });
    expect(p.files[1].content).toBe(SRC);
  });

  it("rewrites only the module line of an existing gnomod.toml", () => {
    const p = importedProject({ id: "p1", name: "Poll", pkgPath: "gno.land/r/g1abc/poll", files: [{ path: "gnomod.toml", content: MOD }, { path: "poll.gno", content: SRC }] });
    expect(p.files[0].content).toBe('module = "gno.land/r/g1abc/poll"\ngno = "0.9"\n');
    expect(p.files[1].content).toBe(SRC);
    expect(p.templateId).toBe("imported");
  });

  it("refuses binary files, empty selections and oversized packages", () => {
    const bin: RawFile = { path: "poll.gno", bytes: new Uint8Array([0xff, 0xfe, 0x00]) };
    expect(scanImport([bin, f("ok.gno", SRC)]).candidates[0].skipped).toEqual(["poll.gno (not UTF-8 text)"]);
    expect(scanImport([]).error).toMatch(/no files/);
    expect(scanImport([f("notes.txt", "x")]).error).toMatch(/No Gno package/);
    const big = scanImport([f("gnomod.toml", MOD), f("poll.gno", SRC + "//".padEnd(1_600_000, "x"))]);
    expect(candidateProblem(big.candidates[0])).toMatch(/limit is 1.5 MB/);
  });
});
