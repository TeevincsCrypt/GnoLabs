import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DocsView } from "@/components/docs/docs-view";
import { LoadingBlock } from "@/components/ui/spinner";
import { DOCS } from "@/lib/docs.generated";

export const metadata: Metadata = { title: "Documentation" };

export function generateStaticParams() {
  return DOCS.map((d) => ({ slug: d.slug }));
}

async function Doc({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS.find((d) => d.slug === slug);
  if (!doc) notFound();
  return <DocsView doc={doc} />;
}

export default function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<LoadingBlock label="Loading…" />}>
      <Doc params={params} />
    </Suspense>
  );
}
