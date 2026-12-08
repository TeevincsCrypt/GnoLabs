import * as React from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      <div className="rounded-lg border border-border bg-surface p-2.5 text-subtle [&_svg]:size-5">{icon ?? <Inbox />}</div>
      <div className="text-[13px] font-medium text-fg">{title}</div>
      {description && <div className="max-w-sm text-xs text-muted">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, action, className }: { title?: string; message?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-muted/50 px-3 py-2.5 text-xs", className)} role="alert">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <div className="font-medium text-danger">{title}</div>
        {message && <div className="mt-0.5 break-words text-muted">{message}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

export function Notice({ tone = "info", children, className, icon }: { tone?: "info" | "warning" | "success" | "danger"; children: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  const tones = {
    info: "border-info/25 bg-info-muted/40 text-info",
    warning: "border-warning/25 bg-warning-muted/40 text-warning",
    success: "border-accent/25 bg-accent-muted/40 text-accent",
    danger: "border-danger/25 bg-danger-muted/40 text-danger",
  };
  return (
    <div className={cn("flex items-start gap-2 rounded-md border px-3 py-2 text-xs", tones[tone], className)}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-3.5">{icon}</span>}
      <div className="min-w-0 flex-1 text-fg/90">{children}</div>
    </div>
  );
}
