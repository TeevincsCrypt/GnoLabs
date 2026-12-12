import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyzer";
import { candidateProblem, filesFromZip, scanImport } from "@/lib/forge/import";

// The poll realm offered for download at /proof/gnolabs-poll.zip, used in the
// recording guide (docs/record-proof.md).
const root = join(__dirname, "..");
const zip = new Uint8Array(readFileSync(join(root, "public/proof/gnolabs-poll.zip")));

describe("proof project zip", () => {
  it("imports as one realm package named poll", () => {
    const scan = scanImport(filesFromZip(zip));
    expect(scan.error).toBeUndefined();
    expect(scan.candidates).toHaveLength(1);
    const c = scan.candidates[0];
    expect(c.packageName).toBe("poll");
    expect(candidateProblem(c)).toBeUndefined();
    expect(c.files.map((f) => f.path)).toEqual(["README.md", "gnomod.toml", "poll.gno", "poll_test.gno"]);
  });

  it("matches the sources in proof-projects/poll", () => {
    for (const f of scanImport(filesFromZip(zip)).candidates[0].files) {
      expect(f.content).toBe(readFileSync(join(root, "proof-projects/poll", f.path), "utf8"));
    }
  });

  it("has exactly the one low finding the guide uses for the AI fix", () => {
    const { files } = scanImport(filesFromZip(zip)).candidates[0];
    const { findings } = analyze(files, "gno.land/r/g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5/poll");
    expect(findings.map((f) => [f.ruleId, f.severity])).toEqual([["GS011", "low"]]);
  });
});
