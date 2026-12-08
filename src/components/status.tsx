import { AlertTriangle, CheckCircle2, CircleDashed, CircleSlash, Clock, Loader2, PackageX, XCircle } from "lucide-react";
import type { DeploymentRecord, ExecStatus, Severity } from "@/lib/types";
import { Badge } from "./ui/badge";

export const EXEC_STATUS_LABEL: Record<ExecStatus, string> = {
  success: "Passed",
  failure: "Failed",
  toolchain_unavailable: "Toolchain unavailable",
  dependency_missing: "Missing dependency",
  timeout: "Timed out",
  error: "Error",
};

export function ExecStatusBadge({ status, action }: { status: ExecStatus; action?: string }) {
  const label =
    status === "success" ? (action === "lint" ? "Compiled" : action === "fmt" ? "Formatted" : "Passed")
    : status === "failure" ? (action === "lint" ? "Compile errors" : action === "test" ? "Tests failed" : "Failed")
    : EXEC_STATUS_LABEL[status];
  switch (status) {
    case "success":
      return <Badge tone="success"><CheckCircle2 />{label}</Badge>;
    case "failure":
      return <Badge tone="danger"><XCircle />{label}</Badge>;
    case "dependency_missing":
      return <Badge tone="warning"><PackageX />{label}</Badge>;
    case "toolchain_unavailable":
      return <Badge tone="neutral"><CircleSlash />{label}</Badge>;
    case "timeout":
      return <Badge tone="warning"><Clock />{label}</Badge>;
    default:
      return <Badge tone="danger"><AlertTriangle />{label}</Badge>;
  }
}

const SEV_TONE: Record<Severity, "critical" | "danger" | "warning" | "info" | "neutral"> = {
  critical: "critical",
  high: "danger",
  medium: "warning",
  low: "info",
  info: "neutral",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={SEV_TONE[severity]} className="uppercase tracking-wide text-[10px]">{severity}</Badge>;
}

export function DeployStatusBadge({ status }: { status: DeploymentRecord["status"] }) {
  switch (status) {
    case "live":
      return <Badge tone="success"><CheckCircle2 />Live</Badge>;
    case "committed":
      return <Badge tone="success"><CheckCircle2 />Committed</Badge>;
    case "inert":
      return <Badge tone="warning"><Clock />Inert (awaiting approval)</Badge>;
    case "submitted":
      return <Badge tone="info"><Loader2 className="animate-spin" />Submitted</Badge>;
    case "prepared":
      return <Badge tone="neutral"><CircleDashed />Prepared</Badge>;
    case "failed":
      return <Badge tone="danger"><XCircle />Failed</Badge>;
    default:
      return <Badge tone="neutral"><CircleDashed />Unknown</Badge>;
  }
}

export function Dot({ tone }: { tone: "ok" | "warn" | "err" | "idle" }) {
  const c = { ok: "bg-success", warn: "bg-warning", err: "bg-danger", idle: "bg-subtle" }[tone];
  return <span className={`inline-block size-1.5 shrink-0 rounded-full ${c}`} />;
}
