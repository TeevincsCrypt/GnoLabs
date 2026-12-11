import { describe, expect, it } from "vitest";
import { sentBy, touchesPackage, type IndexedTx } from "@/lib/gno/indexer";
import { activityOf } from "@/lib/gno/showcase";

// Shape of an Onyx transaction as the public tx-indexer returns it: an auth
// create_session message (not decoded by the indexer) before the MsgCall.
const onyxCall = (pkg_path: string, caller: string, success = true): IndexedTx => ({
  hash: "kvzvmvJeylCKYAnBh99P7hfISy9HDXKQJv7cMecES2Q=",
  block_height: 1772606,
  success,
  gas_used: 7698928,
  gas_wanted: 9500000,
  memo: "",
  messages: [
    { typeUrl: "create_session", route: "auth", value: { __typename: "UnexpectedMessage" } },
    { typeUrl: "exec", route: "vm", value: { __typename: "MsgCall", caller, func: "Sit", args: [], send: "", pkg_path } },
  ],
  response: { error: "", log: "" },
}) as IndexedTx;

const MINE = "gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/counter";
const OTHER = "gno.land/r/g1pz0jmxzathsvfgkykscuugcz3vjq7xg5s9p7rw/foulbrew";

describe("indexer result checks", () => {
  it("does not take an undecoded message as a call to the package", () => {
    const tx = onyxCall(OTHER, "g1srdll9xpmuvm3jflkunlw8jtgkn55vmcl0799s");
    expect(tx.messages.some((m) => touchesPackage(m, MINE))).toBe(false);
    expect(tx.messages.some((m) => touchesPackage(m, OTHER))).toBe(true);
  });
  it("matches a deployment by its package path", () => {
    const m = { typeUrl: "add_package", route: "vm", value: { __typename: "MsgAddPackage", creator: "g1a", package: { path: MINE, name: "counter" } } };
    expect(touchesPackage(m, MINE)).toBe(true);
    expect(sentBy(m, "g1a")).toBe(true);
  });
  it("matches the sender per message type only", () => {
    const tx = onyxCall(OTHER, "g1caller");
    expect(tx.messages.some((m) => sentBy(m, "g1caller"))).toBe(true);
    expect(tx.messages.some((m) => sentBy(m, "g1someone"))).toBe(false);
  });
  it("counts only successful calls to the package itself", () => {
    const a = activityOf(MINE, [onyxCall(OTHER, "g1x"), onyxCall(MINE, "g1y"), onyxCall(MINE, "g1y"), onyxCall(MINE, "g1z", false)]);
    expect(a.calls).toBe(2);
    expect(a.callers).toBe(1);
  });
});
