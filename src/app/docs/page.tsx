import type { Metadata } from "next";
import { DocsView } from "@/components/docs/docs-view";
import { DOCS } from "@/lib/docs.generated";

export const metadata: Metadata = { title: "Documentation" };

export default function DocsIndex() {
  return <DocsView doc={DOCS[0]} />;
}
