"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Download } from "lucide-react";
import { Logo } from "@/components/shell/sidebar";
import { Markdown, headingSlug } from "@/components/ui/misc";
import { BRAND } from "@/lib/brand";

/** The whitepaper as a public page: hero, table of contents, body, print to PDF. */
export function WhitepaperView({ content }: { content: string }) {
  const text = React.useMemo(
    () => content.replaceAll("GnoLabs", BRAND.product).replaceAll("GnoForge", BRAND.forge).replaceAll("GnoLens", BRAND.lens),
    [content],
  );
  // The title block (title, subtitle, version, notice) becomes the hero; the body starts at the first section.
  const start = text.indexOf("\n## ");
  const head = start > 0 ? text.slice(0, start) : "";
  const body = start > 0 ? text.slice(start + 1) : text;
  const subtitle = /\*\*(.+?)\*\*/.exec(head)?.[1] ?? "";
  const version = /^Version .+$/m.exec(head)?.[0] ?? "";
  const notice = /^> (.+(?:\n> .+)*)/m.exec(head)?.[1].replace(/\n> /g, " ") ?? "";
  const toc = [...body.matchAll(/^## (.+)$/gm)].map((m) => ({ title: m[1], id: headingSlug(m[1]) }));

  return (
    <div className="min-h-screen bg-white text-fg">
      <header className="sticky top-0 z-40 border-b border-border bg-white/85 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="size-8" />
            <span className="text-[15px] font-bold tracking-tight">{BRAND.product}</span>
            <span className="text-[13px] text-subtle">/ Whitepaper</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-[13px] font-semibold hover:bg-hover sm:inline-flex"
            >
              <Download className="size-3.5" />
              Save as PDF
            </button>
            <Link href="/overview" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-white hover:bg-ink-soft">
              Open the app
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <section className="border-b border-border bg-gradient-to-b from-surface to-white">
        <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg print:hidden">
            <ArrowLeft className="size-3.5" />
            Home
          </Link>
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
            <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] tracking-normal text-white normal-case">Whitepaper</span>
            {version}
          </div>
          <h1 className="mt-5 max-w-3xl text-balance text-[40px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[56px]">{BRAND.product}</h1>
          <p className="mt-4 max-w-2xl text-balance text-[19px] leading-relaxed text-muted">{subtitle}</p>
          {notice && <p className="mt-6 max-w-2xl text-[13px] text-subtle">{notice}</p>}
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl gap-12 px-6 py-12">
        <nav aria-label="Contents" className="sticky top-20 hidden w-56 shrink-0 self-start lg:block print:hidden">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">Contents</div>
          <ol className="space-y-1 text-[13.5px]">
            {toc.map((t) => (
              <li key={t.id}>
                <a href={`#${t.id}`} className="block rounded-md px-2 py-1 text-muted hover:bg-hover hover:text-fg">
                  {t.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="min-w-0 max-w-3xl flex-1">
          <Markdown anchors className="prose-paper">
            {body}
          </Markdown>
        </article>
      </div>

      <footer className="border-t border-border print:hidden">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="font-semibold text-fg">{BRAND.product} · {BRAND.tagline}</span>
          <span className="text-subtle">{BRAND.disclaimer}</span>
        </div>
      </footer>
    </div>
  );
}
