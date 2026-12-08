"use client";
import * as React from "react";
import * as T from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ className, ...props }: React.ComponentProps<typeof T.List>) {
  return <T.List className={cn("flex items-center gap-0.5 border-b border-border px-2", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        "relative -mb-px flex h-8 items-center gap-1.5 border-b-2 border-transparent px-2.5 text-xs font-medium text-muted transition-colors hover:text-fg data-[state=active]:border-accent data-[state=active]:text-fg cursor-pointer [&_svg]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}
