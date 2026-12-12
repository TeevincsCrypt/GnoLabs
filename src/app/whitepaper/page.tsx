import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WhitepaperView } from "@/components/whitepaper/whitepaper-view";
import { BRAND } from "@/lib/brand";
import { DOCS } from "@/lib/docs.generated";

export const metadata: Metadata = {
  title: "Whitepaper",
  description: `${BRAND.product}: a verifiable workspace for building, testing and shipping Gno realms.`,
};

export default function WhitepaperPage() {
  const doc = DOCS.find((d) => d.slug === "whitepaper");
  if (!doc) notFound();
  return <WhitepaperView content={doc.content} />;
}
