import type { Metadata } from "next";
import { ProjectList } from "@/components/forge/project-list";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: BRAND.forge };

export default function ForgePage() {
  return <ProjectList />;
}
