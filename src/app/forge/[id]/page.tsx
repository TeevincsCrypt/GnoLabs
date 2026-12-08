import { Suspense } from "react";
import { ForgeIde } from "@/components/forge/ide";
import { LoadingBlock } from "@/components/ui/spinner";

async function Ide({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ForgeIde projectId={id} />;
}

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<LoadingBlock label="Loading project…" />}>
      <Ide params={params} />
    </Suspense>
  );
}
