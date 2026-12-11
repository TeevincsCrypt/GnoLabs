import { describe, expect, it } from "vitest";
import { callArgsOf, checkArg, checkSend, decodeCallResult, gnokeyCallCommand } from "@/lib/gno/call";

describe("MsgCall helpers", () => {
  it("leaves out cur realm", () => {
    expect(callArgsOf([{ name: "cur", type: "realm" }, { name: "id", type: "int" }])).toEqual([{ name: "id", type: "int" }]);
  });
  it("checks basic argument types", () => {
    expect(checkArg("string", "")).toEqual({});
    expect(checkArg("int", "-42")).toEqual({});
    expect(checkArg("int", "4.2").error).toMatch(/whole number/);
    expect(checkArg("uint8", "256").error).toMatch(/Out of range/);
    expect(checkArg("uint64", "18446744073709551615")).toEqual({});
    expect(checkArg("bool", "yes").error).toMatch(/true or false/);
    expect(checkArg("float64", "1.5")).toEqual({});
    expect(checkArg("address", "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")).toEqual({});
    expect(checkArg("address", "bob").warning).toMatch(/g1/);
    expect(checkArg("[]string", "a").error).toMatch(/cannot be passed/);
    expect(checkArg("Kind", "x").warning).toMatch(/basic type/);
  });
  it("checks the coins sent", () => {
    expect(checkSend("")).toBeUndefined();
    expect(checkSend("1000000ugnot")).toBeUndefined();
    expect(checkSend("1gnot")).toMatch(/ugnot/);
    expect(checkSend("0ugnot")).toMatch(/ugnot/);
  });
  it("decodes the returned values", () => {
    expect(decodeCallResult(btoa('("5" int)\n'))).toBe('("5" int)');
    expect(decodeCallResult(null)).toBeUndefined();
    expect(decodeCallResult("")).toBeUndefined();
  });
  it("quotes arguments in the gnokey command", () => {
    const cmd = gnokeyCallCommand({ pkgPath: "gno.land/r/a/b", func: "Post", args: ["it's here"], send: "", gasWanted: 10, fee: 1, chainId: "onyx-1", rpcUrl: "https://rpc" });
    expect(cmd).toContain(`-args 'it'\\''s here'`);
    expect(cmd).not.toContain("-send");
    expect(cmd).toContain('-memo "Called with GnoLabs"');
  });
});
