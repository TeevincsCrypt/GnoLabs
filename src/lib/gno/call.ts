/**
 * Helpers for MsgCall. Arguments travel as strings and the VM converts each
 * one to the parameter's type; only basic kinds (string, bool, integers,
 * floats) and named types built on them convert. `cur realm` is supplied by
 * the VM and is never passed.
 */

export interface FuncParam {
  name: string;
  type: string;
}

export const DEFAULT_CALL_GAS = 10_000_000;

export function callArgsOf(params: FuncParam[]): FuncParam[] {
  return params.filter((p) => p.type !== "realm");
}

const INT_RANGES: Record<string, [bigint, bigint]> = {
  int8: [-(2n ** 7n), 2n ** 7n - 1n],
  int16: [-(2n ** 15n), 2n ** 15n - 1n],
  int32: [-(2n ** 31n), 2n ** 31n - 1n],
  rune: [-(2n ** 31n), 2n ** 31n - 1n],
  int: [-(2n ** 63n), 2n ** 63n - 1n],
  int64: [-(2n ** 63n), 2n ** 63n - 1n],
  uint8: [0n, 2n ** 8n - 1n],
  byte: [0n, 2n ** 8n - 1n],
  uint16: [0n, 2n ** 16n - 1n],
  uint32: [0n, 2n ** 32n - 1n],
  uint: [0n, 2n ** 64n - 1n],
  uint64: [0n, 2n ** 64n - 1n],
};

/** Checks one argument against its declared type. */
export function checkArg(type: string, value: string): { error?: string; warning?: string } {
  const t = type.trim();
  if (t === "string") return {};
  if (t === "bool") return value === "true" || value === "false" ? {} : { error: "Enter true or false." };
  if (t in INT_RANGES) {
    if (!/^-?\d+$/.test(value.trim())) return { error: `Enter a whole number (${t}).` };
    const n = BigInt(value.trim());
    const [lo, hi] = INT_RANGES[t];
    return n < lo || n > hi ? { error: `Out of range for ${t}.` } : {};
  }
  if (t === "float32" || t === "float64") return value.trim() !== "" && Number.isFinite(Number(value)) ? {} : { error: `Enter a number (${t}).` };
  if (t === "address" || t === "std.Address") {
    return /^g1[02-9ac-hj-np-z]{38}$/.test(value.trim()) ? {} : { warning: "This does not look like a g1… address." };
  }
  if (/^(\[|map\[|\*|chan |func)/.test(t)) return { error: `${t} cannot be passed in a transaction: only basic types convert from text.` };
  return { warning: `Sent as text; the chain rejects it unless ${t} is built on a basic type.` };
}

/** Coins sent with the call: empty, or an amount of ugnot such as "1000000ugnot". */
export function checkSend(send: string): string | undefined {
  const s = send.trim();
  if (!s) return undefined;
  return /^\d+ugnot$/.test(s) && BigInt(s.slice(0, -5)) > 0n ? undefined : 'Use an amount like "1000000ugnot" (1 GNOT), or leave it empty.';
}

/** deliver_tx Data holds the function's results as text, base64-encoded. */
export function decodeCallResult(data: string | null | undefined): string | undefined {
  if (!data) return undefined;
  try {
    const bin = atob(data);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes).trim();
    return text || undefined;
  } catch {
    return undefined;
  }
}

/** The gnokey command for the same call, with the values entered. */
/** Memo on every call GnoLabs prepares; fixed for the same reason as DEPLOY_MEMO. */
export const CALL_MEMO = "Called with GnoLabs";

export function gnokeyCallCommand(o: { pkgPath: string; func: string; args: string[]; send: string; gasWanted: number; fee?: number; chainId: string; rpcUrl: string }): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return [
    "gnokey maketx call \\",
    `  -pkgpath ${o.pkgPath} \\`,
    `  -func ${o.func} \\`,
    ...o.args.map((a) => `  -args ${q(a)} \\`),
    ...(o.send.trim() ? [`  -send ${o.send.trim()} \\`] : []),
    `  -gas-fee ${o.fee ?? "<fee>"}ugnot -gas-wanted ${o.gasWanted} \\`,
    `  -memo "${CALL_MEMO}" \\`,
    `  -broadcast -chainid ${o.chainId} -remote ${o.rpcUrl} \\`,
    "  <your-key-name>",
  ].join("\n");
}
