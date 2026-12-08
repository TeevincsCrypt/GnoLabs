"use client";
import * as React from "react";
import * as TT from "@radix-ui/react-tooltip";

export const TooltipProvider = TT.Provider;

export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <TT.Root delayDuration={250}>
      <TT.Trigger asChild>{children}</TT.Trigger>
      <TT.Portal>
        <TT.Content side={side} sideOffset={6} className="z-50 max-w-xs rounded border border-border bg-elevated px-2 py-1 text-[11px] text-fg shadow-lg">
          {content}
        </TT.Content>
      </TT.Portal>
    </TT.Root>
  );
}
