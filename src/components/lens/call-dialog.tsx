"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Play, Terminal, Wallet, XCircle } from "lucide-react";
import { api } from "@/lib/client/api";
import { callFunction } from "@/lib/wallet/adena";
import { feeFor } from "@/lib/forge/deploy";
import { CALL_MEMO, callArgsOf, checkArg, checkSend, decodeCallResult, DEFAULT_CALL_GAS, gnokeyCallCommand, type FuncParam } from "@/lib/gno/call";
import type { GnoNetwork } from "@/lib/gno/networks";
import { formatNumber, formatUgnot, ugnotFromCoins } from "@/lib/utils";
import { useWallet } from "../providers/wallet";
import { Dialog, DialogContent } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input, Label } from "../ui/input";
import { ErrorState, Notice } from "../ui/states";
import { Spinner } from "../ui/spinner";
import { RealFundsConfirm } from "../forge/deploy-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { CopyButton, Field } from "../ui/misc";


interface CallOutcome {
  ok: boolean;
  hash?: string;
  height?: string;
  gasUsed?: string;
  result?: string;
  error?: string;
}

export function CallDialog({ open, onOpenChange, network, path, func, status, onCalled }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  network: GnoNetwork;
  path: string;
  func: { name: string; signature: string; params: FuncParam[] };
  /** package status from vm/qpkgmeta_json, when known */
  status?: string;
  onCalled?: () => void;
}) {
  const wallet = useWallet();
  const params = callArgsOf(func.params);
  const [args, setArgs] = React.useState<string[]>([]);
  const [send, setSend] = React.useState("");
  const [gasWanted, setGasWanted] = React.useState(DEFAULT_CALL_GAS);
  const [fee, setFee] = React.useState<number | "">("");
  const [feeBasis, setFeeBasis] = React.useState("");
  const [balance, setBalance] = React.useState<number | undefined>();
  const [authorized, setAuthorized] = React.useState(false);
  const [realFundsOk, setRealFundsOk] = React.useState(false);
  const [signing, setSigning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [outcome, setOutcome] = React.useState<CallOutcome | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setArgs(params.map((p) => (p.type === "bool" ? "false" : "")));
    setSend("");
    setGasWanted(DEFAULT_CALL_GAS);
    setAuthorized(false);
    setRealFundsOk(false);
    setError(null);
    setOutcome(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, func.name]);

  React.useEffect(() => {
    if (!open) return;
    api.lens<{ gas: string; price: string } | null>(network.id, "gasprice").then(
      (gp) => {
        const f = feeFor(gasWanted, gp);
        if (f) {
          setFee(f.fee);
          setFeeBasis(f.basis);
        } else {
          setFeeBasis("The chain did not return a gas price. Enter the fee manually.");
        }
      },
      () => setFeeBasis("Could not query the gas price. Enter the fee manually."),
    );
  }, [open, network.id, gasWanted]);

  React.useEffect(() => {
    if (!open || !wallet.address) return;
    api.lens<{ coins?: string } | null>(network.id, "account", { address: wallet.address }).then(
      (a) => setBalance(a ? ugnotFromCoins(a.coins) : 0),
      () => setBalance(undefined),
    );
  }, [open, network.id, wallet.address, outcome]);

  const checks = params.map((p, i) => checkArg(p.type, args[i] ?? ""));
  const sendError = checkSend(send);
  const feeNum = typeof fee === "number" ? fee : NaN;
  const sendNum = send.trim() ? Number(send.trim().slice(0, -5)) : 0;
  const wrongNetwork = wallet.connected && wallet.chainId !== network.chainId;

  const blockers: string[] = [];
  if (network.readOnly) blockers.push(`${network.name} is read-only in GnoLabs. Use the gnokey command.`);
  if (status && status !== "live") blockers.push(`The package is ${status}; only live packages can be called.`);
  if (!wallet.installed) blockers.push("Install Adena to sign the call.");
  else if (!wallet.connected) blockers.push("Connect Adena.");
  else if (wrongNetwork) blockers.push(`Switch Adena to ${network.name}.`);
  checks.forEach((c, i) => c.error && blockers.push(`${params[i].name}: ${c.error}`));
  if (sendError) blockers.push(sendError);
  if (!Number.isFinite(feeNum) || feeNum <= 0) blockers.push("Set a gas fee.");
  if (!Number.isFinite(gasWanted) || gasWanted < 100_000) blockers.push("Set gas wanted (at least 100,000).");
  if (balance !== undefined && Number.isFinite(feeNum) && balance < feeNum + sendNum) blockers.push(`Balance (${formatUgnot(balance)}) does not cover the fee${sendNum ? " and the coins sent" : ""}. ${network.faucetUrl ? "Use the faucet first." : "Fund the account first."}`);

  const submit = async () => {
    if (!wallet.address) return;
    setError(null);
    setSigning(true);
    try {
      const res = await callFunction({
        caller: wallet.address, pkgPath: path, func: func.name, args, send: send.trim(), gasWanted, gasFee: feeNum,
        network: { chainId: network.chainId, rpcUrl: network.rpcUrl }, memo: CALL_MEMO,
      });
      const check = res.check_tx?.ResponseBase;
      const deliver = res.deliver_tx?.ResponseBase;
      const err = check?.Error ?? deliver?.Error;
      setOutcome({
        ok: !err,
        hash: res.hash || undefined,
        height: res.height && res.height !== "0" ? res.height : undefined,
        gasUsed: res.deliver_tx?.GasUsed,
        result: err ? undefined : decodeCallResult(deliver?.Data),
        error: err ? ((err.value as string) || (check?.Log || deliver?.Log || "").split("\n")[0] || String(err["@type"])) : undefined,
      });
      onCalled?.();
    } catch (e) {
      // Declined in Adena, or refused by the node before inclusion: no block, no fee charged.
      setError((e as Error).message);
    } finally {
      setSigning(false);
    }
  };

  const cmd = gnokeyCallCommand({ pkgPath: path, func: func.name, args, send, gasWanted, fee: Number.isFinite(feeNum) ? feeNum : undefined, chainId: network.chainId, rpcUrl: network.rpcUrl });

  return (
    <Dialog open={open} onOpenChange={(o) => !signing && onOpenChange(o)}>
      <DialogContent wide title={`Call ${func.name}`} description={<>MsgCall to <span className="font-mono">{path}</span> on chain <span className="font-mono">{network.chainId}</span>. A call is a transaction: it changes the realm&apos;s state and costs a fee.</>}>
        <Tabs defaultValue="adena">
          <TabsList className="-mx-5 -mt-2 mb-4 px-5">
            <TabsTrigger value="adena"><Wallet />Adena wallet</TabsTrigger>
            <TabsTrigger value="gnokey"><Terminal />gnokey (CLI)</TabsTrigger>
          </TabsList>
          <TabsContent value="adena">
            {outcome ? (
              <CallResult outcome={outcome} network={network} path={path} func={func.name} onAgain={() => { setOutcome(null); setAuthorized(false); setRealFundsOk(false); }} />
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-3">
                  <code className="block rounded border border-border bg-code px-2.5 py-1.5 font-mono text-[11.5px]">{func.signature}</code>
                  {params.length === 0 && <p className="text-xs text-muted">This function takes no arguments.</p>}
                  {params.map((p, i) => (
                    <div key={p.name} className="space-y-1">
                      <Label htmlFor={`arg-${p.name}`}>{p.name} <span className="font-mono text-subtle">{p.type}</span></Label>
                      <Input
                        id={`arg-${p.name}`}
                        value={args[i] ?? ""}
                        onChange={(e) => setArgs((a) => a.map((v, j) => (j === i ? e.target.value : v)))}
                        className="font-mono text-[12px]"
                        disabled={signing}
                      />
                      {checks[i]?.error && args[i] !== "" && <p className="text-[11px] text-danger">{checks[i].error}</p>}
                      {checks[i]?.warning && <p className="text-[11px] text-warning">{checks[i].warning}</p>}
                    </div>
                  ))}
                  <div className="space-y-1">
                    <Label htmlFor="send">Send coins (optional)</Label>
                    <Input id="send" value={send} onChange={(e) => setSend(e.target.value)} placeholder="e.g. 1000000ugnot" className="font-mono text-[12px]" disabled={signing} />
                    <p className="text-[11px] text-subtle">Coins attached to the call, paid to the realm. Leave empty unless the function expects a payment.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="cgw">Gas wanted</Label>
                      <Input id="cgw" type="number" min={100000} step={1000000} value={gasWanted} onChange={(e) => setGasWanted(Number(e.target.value))} className="font-mono" disabled={signing} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cfee">Gas fee (ugnot)</Label>
                      <Input id="cfee" type="number" min={1} value={fee} onChange={(e) => setFee(e.target.value === "" ? "" : Number(e.target.value))} className="font-mono" disabled={signing} />
                    </div>
                  </div>
                  <p className="text-[11px] text-subtle">{feeBasis}</p>
                </div>
                <div className="space-y-4">
                  <div className="rounded-md border border-border px-3 py-1">
                    <Field label="Network">{network.name} <span className="font-mono text-subtle">({network.chainId})</span></Field>
                    <Field label="Caller" mono>{wallet.address ?? "—"}</Field>
                    <Field label="Balance">{balance === undefined ? "—" : formatUgnot(balance)}</Field>
                    <Field label="Max fee">{Number.isFinite(feeNum) ? `${formatNumber(feeNum)} ugnot (${formatUgnot(feeNum)})` : "—"}</Field>
                  </div>
                  {wrongNetwork && (
                    <Notice tone="warning">
                      Adena is on <span className="font-mono">{wallet.chainId}</span>.{" "}
                      <Button size="sm" variant="secondary" onClick={() => wallet.switchTo({ chainId: network.chainId, name: network.name, rpcUrl: network.rpcUrl })}>Switch Adena to {network.name}</Button>
                    </Notice>
                  )}
                  {!wallet.connected && wallet.installed && <Button variant="primary" onClick={wallet.connect}><Wallet />Connect Adena</Button>}
                  {blockers.length > 0 ? (
                    <Notice tone="warning"><ul className="list-disc space-y-0.5 pl-4">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></Notice>
                  ) : (
                    <div className="space-y-2">
                      <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-surface p-3 text-xs">
                        <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">I authorize calling <span className="font-mono">{func.name}</span> on <span className="font-mono">{path}</span>{send.trim() ? <> and sending <span className="font-mono">{send.trim()}</span></> : null}. Adena will show the transaction for my final approval, and the fee is paid from my account.</span>
                      </label>
                      {network.realFunds && <RealFundsConfirm network={network} checked={realFundsOk} onChange={setRealFundsOk} action="call" />}
                    </div>
                  )}
                  {error && <ErrorState title="The call was not completed" message={<>{error}<span className="mt-1 block text-[11px] text-muted">Declined in Adena, or refused by the node before it reached a block; nothing was recorded on chain.</span></>} />}
                  <Button variant="primary" size="lg" className="w-full" disabled={blockers.length > 0 || !authorized || (network.realFunds && !realFundsOk) || signing} onClick={submit}>
                    {signing ? <><Spinner className="text-white" />Waiting for Adena approval…</> : <><Play />Review &amp; sign in Adena</>}
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>
          <TabsContent value="gnokey">
            <div className="space-y-2 text-xs">
              <p className="text-muted">The same call from the command line, with the values entered in the Adena tab. Add <span className="font-mono">-simulate only</span> to estimate gas first.</p>
              <div className="relative">
                <pre className="overflow-x-auto rounded border border-border bg-code p-2.5 pr-9 font-mono text-[11px]">{cmd}</pre>
                <CopyButton text={cmd} className="absolute right-1 top-1" />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function CallResult({ outcome, network, path, func, onAgain }: { outcome: CallOutcome; network: GnoNetwork; path: string; func: string; onAgain: () => void }) {
  return (
    <div className="space-y-4" data-testid="call-result">
      <div className="flex items-center gap-2 text-sm font-medium">
        {outcome.ok ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-danger" />}
        {outcome.ok ? `${func} succeeded` : `${func} failed`}
      </div>
      <div className="rounded-md border border-border px-3 py-1">
        {outcome.hash && <Field label="Tx hash" mono><span className="inline-flex items-center gap-1">{outcome.hash}<CopyButton text={outcome.hash} /></span></Field>}
        {outcome.height && <Field label="Block" mono>#{outcome.height}</Field>}
        {outcome.gasUsed && <Field label="Gas used" mono>{formatNumber(Number(outcome.gasUsed))}</Field>}
        {outcome.result && <Field label="Returned" mono>{outcome.result}</Field>}
      </div>
      {outcome.error && <ErrorState title="The chain rejected the call" message={outcome.error} />}
      <div className="flex flex-wrap gap-2">
        {outcome.hash && <Button asChild variant="secondary"><Link href={`/debugger?network=${network.id}&hash=${encodeURIComponent(outcome.hash)}`}>Open in Debugger</Link></Button>}
        {network.webUrl && <Button asChild variant="ghost"><a href={`${network.webUrl}/${path.replace(/^gno\.land\//, "")}`} target="_blank" rel="noreferrer">gnoweb</a></Button>}
        <Button variant="ghost" onClick={onAgain}>Call again</Button>
      </div>
    </div>
  );
}
