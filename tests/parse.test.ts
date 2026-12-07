import { describe, expect, it } from "vitest";
import { parseDiagnostics, parseMissingDependencies, parseTests, relativize } from "@/lib/exec/parse";

describe("gno output parsing", () => {
  it("parses lint diagnostics, including continuation lines", () => {
    const out = `bad.gno:4:14: cannot use "hello" (untyped string constant) as int value in variable declaration (code=gnoTypeCheckError)
bad.gno:5:9: undefined: undefinedThing (code=gnoTypeCheckError)
guestbook_test.gno:39:3: not enough arguments in call to uassert.PanicsWithMessage
\thave (*testing.T, string, func())
\twant (uassert.TestingT, uassert.realm, string, any, ...string) (code=gnoTypeCheckError)
/tmp/x: package name "counter" does not match path element "myproj" (code=gnoPackageNameMismatchError)`;
    const d = parseDiagnostics(out, "gno-lint");
    expect(d).toHaveLength(4);
    expect(d[0]).toMatchObject({ file: "bad.gno", line: 4, column: 14, code: "gnoTypeCheckError" });
    expect(d[2].file).toBe("guestbook_test.gno");
    expect(d[2].message).toContain("have (*testing.T, string, func())");
    expect(d[2].code).toBe("gnoTypeCheckError");
    expect(d[3]).toMatchObject({ file: "gnomod.toml", code: "gnoPackageNameMismatchError" });
  });

  it("detects missing dependencies", () => {
    const out = `gno: downloading gno.land/p/nobody/doesnotexist/v0
gno.land/r/gnostudio/demo:0: open /root/.config/gno/pkg/mod/gno.land/p/nobody/doesnotexist/v0: no such file or directory (code=gnoUnknownError)`;
    expect(parseMissingDependencies(out)).toEqual(["gno.land/p/nobody/doesnotexist/v0"]);
  });

  it("parses verbose test output", () => {
    const out = `=== RUN   TestIncrement
--- PASS: TestIncrement (0.00s)
--- GAS:  356695
=== RUN   TestFail
deliberate failure: want 2 got 3
--- FAIL: TestFail (0.01s)
--- GAS:  713846
failed: "TestFail"
FAIL    . 	1.55s`;
    expect(parseTests(out)).toEqual([
      { name: "TestIncrement", status: "pass", durationMs: 0, gas: 356695, output: undefined },
      { name: "TestFail", status: "fail", durationMs: 10, gas: 713846, output: "deliberate failure: want 2 got 3" },
    ]);
  });

  it("strips the workspace prefix", () => {
    expect(relativize("/tmp/gnostudio-abc/a.gno:1:1: x", "/tmp/gnostudio-abc")).toBe("a.gno:1:1: x");
  });
});
