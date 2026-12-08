import { Suspense } from "react";
import type { Metadata } from "next";
import { DebuggerView } from "@/components/debugger/debugger-view";
import { LoadingBlock } from "@/components/ui/spinner";

export const metadata: Metadata = { title: "Transaction Debugger" };

export default function DebuggerPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <DebuggerView />
    </Suspense>
  );
}
