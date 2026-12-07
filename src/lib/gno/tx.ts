import "server-only";
import { Tx } from "@gnolang/tm2-js-client";
import { decodeTxMessages } from "@gnolang/gno-js-client";
import { messageFromLog, type RawDeliverTx } from "./rpc";
import { ERROR_REFERENCE } from "./errors";

export interface GnoFrame {
  func: string;
  pkgPath: string;
  file: string;
  line: number;
  raw: string;
}

export interface TxExecution {
  success: boolean;
  gasWanted: number;
  gasUsed: number;
  errorType?: string;
  errorMessage?: string;
  vmPanic?: string;
  frames: GnoFrame[];
  failedMessageIndex?: number;
  events: unknown[];
  returnData?: string;
  log: string;
  reference?: (typeof ERROR_REFERENCE)[string];
}

export interface DecodedTx {
  messages: Record<string, unknown>[];
  fee?: { gasWanted: string; gasFee: string };
  memo?: string;
  signers: number;
}

export function decodeTx(txB64: string): DecodedTx | { error: string } {
  try {
    const bytes = Uint8Array.from(Buffer.from(txB64, "base64"));
    const tx = Tx.decode(bytes);
    let messages: Record<string, unknown>[];
    try {
      messages = decodeTxMessages(tx.messages) as Record<string, unknown>[];
    } catch {
      messages = tx.messages.map((m) => ({ "@type": m.type_url, undecoded: true }));
    }
    return {
      messages: messages.map((m, i) =>
        m && typeof m === "object" ? m : { "@type": tx.messages[i]?.type_url ?? "unknown", undecoded: true },
      ),
      fee: tx.fee ? { gasWanted: String(tx.fee.gas_wanted), gasFee: tx.fee.gas_fee } : undefined,
      memo: tx.memo,
      signers: tx.signatures.length,
    };
  } catch (e) {
    return { error: `Could not decode transaction bytes: ${(e as Error).message}` };
  }
}

// "Decrement at gno.land/r/gnostudio/counter/counter.gno:30"
const FRAME_RE = /^\s*(?:panic: .*|)([\w.()*[\]]+) at ((gno\.land\/[\w/.-]+?)\/([\w.-]+\.gno)):(\d+)/;

export function parseExecution(d: RawDeliverTx): TxExecution {
  const rb = d.ResponseBase;
  const log = rb.Log ?? "";
  const exec: TxExecution = {
    success: !rb.Error,
    gasWanted: Number(d.GasWanted),
    gasUsed: Number(d.GasUsed),
    frames: [],
    events: rb.Events ?? [],
    log: sanitizeLog(log),
    returnData: rb.Data ? Buffer.from(rb.Data, "base64").toString("utf8") : undefined,
  };
  if (rb.Error) {
    exec.errorType = rb.Error["@type"];
    exec.errorMessage = rb.Error.value || messageFromLog(log, exec.errorType);
    exec.reference = ERROR_REFERENCE[exec.errorType];
  }
  const panic = /VM panic: ([^\n]+)/.exec(log) ?? /^panic: ([^\n]+)/m.exec(log);
  if (panic) exec.vmPanic = panic[1].trim();
  const msgIdx = /msg:(\d+),success:false/.exec(log);
  if (msgIdx) exec.failedMessageIndex = Number(msgIdx[1]);
  for (const line of log.split("\n")) {
    const m = FRAME_RE.exec(line);
    if (m) exec.frames.push({ func: m[1], pkgPath: m[3], file: m[4], line: Number(m[5]), raw: line.trim() });
  }
  if (!exec.success && exec.gasUsed >= exec.gasWanted && exec.errorType !== "/std.OutOfGasError") {
    // gas exhaustion can surface under other error wrappers
    if (/out of gas/i.test(log)) exec.reference = ERROR_REFERENCE["/std.OutOfGasError"];
  }
  return exec;
}

/** Removes node-local Go source paths and long Go stack traces from logs. */
export function sanitizeLog(log: string): string {
  return log
    .split("\n")
    .filter((l) => !/^\s*\d+\s+\/\S+\.go:\d+/.test(l) && !/^\s*\d+\s+toolchain\//.test(l))
    .join("\n")
    .replace(/\/[\w./-]+\/(gno\.land|gnovm|tm2)\/pkg\//g, "$1/pkg/")
    .slice(0, 8000);
}
