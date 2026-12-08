import { Suspense } from "react";
import type { Metadata } from "next";
import { LensFallback, LensView } from "@/components/lens/lens-view";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: BRAND.lens };

export default function LensPage() {
  return (
    <Suspense fallback={<LensFallback />}>
      <LensView />
    </Suspense>
  );
}
