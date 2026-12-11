import { Suspense } from "react";
import type { Metadata } from "next";
import { ShowcaseView } from "@/components/showcase/showcase-view";

export const metadata: Metadata = {
  title: "Showcase",
  description: "Packages deployed through GnoLabs, read live from the chain.",
};

export default function ShowcasePage() {
  return (
    <Suspense>
      <ShowcaseView />
    </Suspense>
  );
}
