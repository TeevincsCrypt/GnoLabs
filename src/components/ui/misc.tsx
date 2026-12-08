"use client";
import * as React from "react";
import { Check, Copy } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn, copyText } from "@/lib/utils";
import { Button } from "./button";

export function CopyButton({ text, className, label }: { text: string; className?: string; label?: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size={label ? "sm" : "icon-sm"}
      className={className}
      aria-label={label ?? "Copy"}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        }
      }}
    >
      {done ? <Check className="text-success" /> : <Copy />}
      {label}
    </Button>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border bg-surface px-1 font-mono text-[10px] text-muted">{children}</kbd>;
}

export function Mono({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("font-mono text-[12px]", className)} {...props} />;
}

/** Key/value row used for chain facts. */
export function Field({ label, children, mono, className }: { label: string; children: React.ReactNode; mono?: boolean; className?: string }) {
  return (
    <div className={cn("grid grid-cols-[130px_1fr] items-baseline gap-3 py-1.5 text-xs", className)}>
      <div className="text-muted">{label}</div>
      <div className={cn("min-w-0 break-all text-fg", mono && "font-mono text-[12px]")}>{children}</div>
    </div>
  );
}

/**
 * Markdown without raw HTML (react-markdown escapes it by default). Links
 * open in a new tab; relative realm links are left as plain text targets.
 */
/** GitHub-style heading anchor: lower case, punctuation dropped, spaces to dashes. */
export function headingSlug(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");
}

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function heading(Tag: "h1" | "h2" | "h3") {
  return function Heading({ children }: { children?: React.ReactNode }) {
    return <Tag id={headingSlug(textOf(children))}>{children}</Tag>;
  };
}

export function Markdown({ children, className, onLink, anchors }: { children: string; className?: string; onLink?: (href: string) => boolean; anchors?: boolean }) {
  return (
    <div className={cn("prose-gno", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          ...(anchors ? { h1: heading("h1"), h2: heading("h2"), h3: heading("h3") } : {}),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              onClick={(e) => {
                if (href && onLink?.(href)) e.preventDefault();
              }}
            >
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

export function PageHeader({ title, description, actions, icon }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border bg-gradient-to-b from-surface to-white px-6 py-6">
      <div className="flex items-center gap-3.5">
        {icon && <div className="rounded-xl bg-ink p-2 text-white shadow-sm [&_svg]:size-[18px]">{icon}</div>}
        <div>
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
