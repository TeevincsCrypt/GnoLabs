"use client";
import * as React from "react";
import { toast } from "sonner";
import { Settings as SettingsIcon } from "lucide-react";
import { api } from "@/lib/client/api";
import { clearAll } from "@/lib/store/db";
import { DEFAULT_SETTINGS, updateSettings, useSettings } from "@/lib/store/settings";
import { BRAND } from "@/lib/brand";
import type { NetworkId } from "@/lib/gno/networks";
import { useWorkspace } from "../providers/workspace";
import { Button } from "../ui/button";
import { Card, CardBody, CardHeader } from "../ui/card";
import { Input, Label } from "../ui/input";
import { Select } from "../ui/select";
import { Badge } from "../ui/badge";
import { ConfirmDialog } from "../ui/dialog";
import { Field, PageHeader } from "../ui/misc";
import { LoadingBlock } from "../ui/spinner";
import { Notice } from "../ui/states";

function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[240px_1fr] sm:items-center">
      <div>
        <Label>{label}</Label>
        {hint && <p className="mt-0.5 text-[11px] text-subtle">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

export function SettingsView() {
  const s = useSettings();
  const { health, availableNetworks, refreshHealth } = useWorkspace();
  const [models, setModels] = React.useState<{ s: "idle" } | { s: "loading" } | { s: "ok"; models: string[]; model?: string; error?: string }>({ s: "idle" });
  const [token, setToken] = React.useState(s.execToken);
  const [clearOpen, setClearOpen] = React.useState(false);

  React.useEffect(() => setToken(s.execToken), [s.execToken]);

  const loadModels = async () => {
    setModels({ s: "loading" });
    try {
      const r = await api.aiModels();
      setModels({ s: "ok", models: r.models, model: r.model, error: r.error });
    } catch (e) {
      setModels({ s: "ok", models: [], error: (e as Error).message });
    }
  };

  return (
    <div>
      <PageHeader icon={<SettingsIcon />} title="Settings" description="Preferences are stored in this browser. Server capabilities are configured with environment variables." />
      <div className="max-w-4xl space-y-4 p-6">
        <Card>
          <CardHeader title="Network" />
          <CardBody className="divide-y divide-border py-0">
            <Row label="Default network" hint="Used by GnoLens, the Debugger and deployments.">
              <Select value={s.network} onValueChange={(v) => updateSettings({ network: v as NetworkId })} options={availableNetworks.map((n) => ({ value: n.id, label: `${n.name} (${n.chainId})${n.readOnly ? " · read-only" : ""}` }))} className="w-80" />
            </Row>
            <Row label="Default deploy gas wanted" hint="Starting value in the deploy dialog. A typical realm addpkg uses 5–20M gas.">
              <Input type="number" min={100000} step={1000000} value={s.deployGasWanted} onChange={(e) => updateSettings({ deployGasWanted: Number(e.target.value) || DEFAULT_SETTINGS.deployGasWanted })} className="w-48 font-mono" />
            </Row>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Editor" />
          <CardBody className="divide-y divide-border py-0">
            <Row label="Font size">
              <Input type="number" min={10} max={22} value={s.editorFontSize} onChange={(e) => updateSettings({ editorFontSize: Math.min(22, Math.max(10, Number(e.target.value) || 13)) })} className="w-24" />
            </Row>
            <Row label="Theme">
              <Select value={s.editorTheme} onValueChange={(v) => updateSettings({ editorTheme: v as typeof s.editorTheme })} options={[{ value: "gnostudio-light", label: `${BRAND.product} light` }, { value: "gnostudio-dark", label: `${BRAND.product} ink (dark)` }, { value: "vs-dark", label: "VS Dark" }, { value: "hc-black", label: "High contrast" }]} className="w-56" />
            </Row>
            <Row label="Word wrap">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-[var(--color-accent)]" checked={s.wordWrap} onChange={(e) => updateSettings({ wordWrap: e.target.checked })} />Wrap long lines</label>
            </Row>
            <Row label="Language support" hint="Gno files use Monaco's Go syntax highlighting. There is no Gno language server; errors come from the gno toolchain.">
              <Badge tone="outline">Go syntax highlighting</Badge>
            </Row>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Toolchain execution" actions={<Button size="sm" variant="ghost" onClick={refreshHealth}>Refresh</Button>} />
          <CardBody className="divide-y divide-border py-0">
            {!health ? <LoadingBlock /> : (
              <>
                <div className="py-2">
                  <Field label="Mode">{health.exec.mode} {health.exec.available ? <Badge tone="success">available</Badge> : <Badge tone="danger">unavailable</Badge>}</Field>
                  {health.exec.version && <Field label="gno version" mono>{health.exec.version}</Field>}
                  <Field label="Detail">{health.exec.detail}</Field>
                </div>
                <Row label="Execution token" hint={health.exec.requiresToken ? "This server requires a token for gno runs (GNOSTUDIO_EXEC_TOKEN). Ask the operator." : "Not required by this server."}>
                  <div className="flex gap-2">
                    <Input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={health.exec.requiresToken ? "Token" : "Not required"} className="w-72 font-mono" autoComplete="off" />
                    <Button onClick={() => { updateSettings({ execToken: token.trim() }); toast.success("Token saved in this browser"); }}>Save</Button>
                  </div>
                </Row>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="AI assistant" />
          <CardBody className="divide-y divide-border py-0">
            <Row label="Enable AI features" hint="Requests go to this server, which calls Groq with its own key. Your code is sent to Groq only when you use an AI action.">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-[var(--color-accent)]" checked={s.aiEnabled} onChange={(e) => updateSettings({ aiEnabled: e.target.checked })} />Enabled</label>
            </Row>
            <Row label="Server configuration">
              {!health ? "…" : health.ai.configured ? <span className="text-xs">Configured · model <span className="font-mono">{health.ai.model}</span> (GROQ_MODEL)</span> : <span className="text-xs text-muted">Not configured: set GROQ_API_KEY.</span>}
            </Row>
            {health?.ai.configured && (
              <Row label="Available models" hint="Live list from Groq's /models endpoint. Change the model with GROQ_MODEL on the server.">
                {models.s === "idle" ? <Button size="sm" onClick={loadModels}>Load models</Button> : models.s === "loading" ? <LoadingBlock className="px-0 py-1" /> : (
                  <div className="text-xs">
                    {models.error && <div className="text-danger">{models.error}</div>}
                    <div className="flex flex-wrap gap-1">{models.models.map((m) => <Badge key={m} tone={m === models.model ? "success" : "outline"} className="font-mono">{m}</Badge>)}</div>
                  </div>
                )}
              </Row>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Data" />
          <CardBody className="space-y-3 text-xs">
            <p className="text-muted">Projects, history, builds, reports and deployment records live in this browser&apos;s IndexedDB. Clearing them cannot be undone; download projects first if you need them.</p>
            <Button variant="danger" onClick={() => setClearOpen(true)}>Clear all local data</Button>
          </CardBody>
        </Card>
        <Notice tone="info">{BRAND.disclaimer}</Notice>
      </div>
      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Clear all local data?"
        description="Deletes every project, snapshot, build, report and deployment record stored by GnoStudio in this browser. On-chain packages are not affected."
        confirmLabel="Delete everything"
        danger
        onConfirm={async () => { await clearAll(); toast.success("Local data cleared"); }}
      />
    </div>
  );
}
