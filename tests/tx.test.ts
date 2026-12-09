import { describe, expect, it } from "vitest";
import { decodeTx, parseExecution } from "@/lib/gno/tx";
import { normalizeTxHash, messageFromLog } from "@/lib/gno/rpc";

// Captured from a local gnodev node (gnolang/gno v1.8.1-rc.1), before the
// rename, so the recorded package path is still gno.land/r/gnostudio/counter.
const INCREMENT_TX =
  "CmEKCi92bS5tX2NhbGwSUwooZzFqZzhtdHV0dTlraGhmd2M0bnhtdWhjcGZ0ZjBwYWpkaGZ2c3FmNSIcZ25vLmxhbmQvci9nbm9zdHVkaW8vY291bnRlcioJSW5jcmVtZW50EhMIgK3iBBIMMTAwMDAwMHVnbm90Gn4KOgoTL3RtLlB1YktleVNlY3AyNTZrMRIjCiED4WE22xceMt9ImTWUHwVuIviYY+NznQq3zUnsQoOcnbISQFC94xJoV0UWxfOEKbRAvUHkH3rUSOs5aod9mbCsk6T1KWAWqN20uTESHfhYI/Skp8z4svBxUaqawxAOFBVBsxk=";

const FAILED_LOG = `msg:0,success:false,log:--= Error =--
Data: errors.FmtError{format:"counter cannot go below zero", args:[]interface {}(nil)}
Msg Traces:
    0  /build/gno/tm2/pkg/errors/errors.go:103 - VM panic: counter cannot go below zero
Stacktrace:
panic: counter cannot go below zero
Decrement at gno.land/r/gnostudio/counter/counter.gno:30


Stack Trace:
    0  /build/gno/tm2/pkg/errors/errors.go:88
    1  /build/gno/gno.land/pkg/sdk/vm/keeper.go:1567
--= /Error =--`;

describe("transactions", () => {
  it("decodes a MsgCall transaction", () => {
    const d = decodeTx(INCREMENT_TX);
    if ("error" in d) throw new Error(d.error);
    expect(d.messages[0]).toMatchObject({
      "@type": "/vm.m_call",
      caller: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      pkg_path: "gno.land/r/gnostudio/counter",
      func: "Increment",
    });
    expect(d.fee).toEqual({ gasWanted: "5000000", gasFee: "1000000ugnot" });
    expect(d.signers).toBe(1);
  });

  it("extracts panic, frames and reference from a failed execution", () => {
    const e = parseExecution({
      ResponseBase: {
        Error: { "@type": "/abci.StringError", value: "counter cannot go below zero" },
        Data: null, Events: null, Log: FAILED_LOG, Info: "",
      },
      GasWanted: "5000000",
      GasUsed: "1051376",
    });
    expect(e.success).toBe(false);
    expect(e.errorMessage).toBe("counter cannot go below zero");
    expect(e.vmPanic).toBe("counter cannot go below zero");
    expect(e.failedMessageIndex).toBe(0);
    expect(e.frames).toEqual([
      { func: "Decrement", pkgPath: "gno.land/r/gnostudio/counter", file: "counter.gno", line: 30, raw: "Decrement at gno.land/r/gnostudio/counter/counter.gno:30" },
    ]);
    expect(e.reference?.title).toBe("Error raised during execution");
    expect(e.log).not.toContain("/build/gno/tm2/pkg/errors/errors.go:88");
  });

  it("normalizes hashes", () => {
    const b64 = "2Fk14cdkAzFEsvTIjcRgF8sNkqM3s92uza5tsi1ul7M=";
    const hex = Buffer.from(b64, "base64").toString("hex");
    expect(normalizeTxHash(b64)).toBe(b64);
    expect(normalizeTxHash(hex)).toBe(b64);
    expect(normalizeTxHash("0x" + hex.toUpperCase())).toBe(b64);
    expect(normalizeTxHash("nope")).toBeNull();
  });

  it("extracts messages from tm2 error logs", () => {
    const log = "--= Error =--\nData: vm.InvalidPkgPathError{abciError:vm.abciError{}}\nMsg Traces:\n    0  /x/gno.land/pkg/sdk/vm/errors.go:89 - package not found: gno.land/r/nope/x\nStack Trace:\n";
    expect(messageFromLog(log)).toBe("package not found: gno.land/r/nope/x");
  });
});
