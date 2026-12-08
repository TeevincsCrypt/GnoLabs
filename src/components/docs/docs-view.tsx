"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { DOCS, type DocPage } from "@/lib/docs.generated";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Markdown, PageHeader } from "../ui/misc";

/** Maps a link inside a doc (README.md, docs/x.md, x.md#anchor) to its in-app page. */
function internalHref(href: string): string | null {
  if (/^[a-z]+:/i.test(href) || href.startsWith("//")) return null;
  if (href.startsWith("#")) return href;
  const [path, hash] = href.split("#");
  const file = path.replace(/^\.\//, "").replace(/^\.\.\//, "");
  const doc = DOCS.find((d) => d.file === file || d.file === `docs/${file}` || d.file.split("/").pop() === file);
  if (!doc) return null;
  return `/docs/${doc.slug}${hash ? `#${hash}` : ""}`;
}

export function DocsView({ doc }: { doc: DocPage }) {
  const router = useRouter();
  // Product names in the docs follow the configured branding.
  const content = React.useMemo(
    () => doc.content.replaceAll("GnoStudio", BRAND.product).replaceAll("GnoForge", BRAND.forge).replaceAll("GnoLens", BRAND.lens),
    [doc.content],
  );
  return (
    <div>
      <PageHeader icon={<BookOpen />} title="Documentation" description={`How ${BRAND.product} works, how to run it, and how to build and deploy Gno packages.`} />
      <div className="flex gap-8 p-6">
        <nav className="sticky top-4 hidden w-52 shrink-0 self-start md:block" aria-label="Documentation">
          <ul className="space-y-0.5 text-sm">
            {DOCS.map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/docs/${d.slug}`}
                  aria-current={d.slug === doc.slug ? "page" : undefined}
                  className={cn("block rounded-md px-2.5 py-1.5", d.slug === doc.slug ? "bg-hover text-fg" : "text-muted hover:bg-hover/60 hover:text-fg")}
                >
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 px-2.5 text-[11px] text-subtle">Source: <span className="font-mono">{doc.file}</span></p>
        </nav>
        <article className="min-w-0 max-w-3xl flex-1">
          <Markdown
            anchors
            onLink={(href) => {
              const to = internalHref(href);
              if (!to) return false;
              if (to.startsWith("#")) document.getElementById(to.slice(1))?.scrollIntoView();
              else router.push(to);
              return true;
            }}
          >
            {content}
          </Markdown>
        </article>
      </div>
    </div>
  );
}
