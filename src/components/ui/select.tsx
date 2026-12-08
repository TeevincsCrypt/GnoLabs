"use client";
import * as React from "react";
import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function Select({ value, onValueChange, options, className, placeholder, disabled }: {
  value: string; onValueChange: (v: string) => void; options: { value: string; label: React.ReactNode; disabled?: boolean }[]; className?: string; placeholder?: string; disabled?: boolean;
}) {
  return (
    <S.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <S.Trigger className={cn("inline-flex h-8 items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 text-[13px] text-fg outline-none hover:border-border-strong disabled:opacity-50 cursor-pointer", className)}>
        <S.Value placeholder={placeholder} />
        <S.Icon>
          <ChevronDown className="size-3.5 text-muted" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} className="z-50 min-w-[var(--radix-select-trigger-width)] rounded-md border border-border bg-elevated p-1 shadow-xl">
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} disabled={o.disabled} className="relative flex cursor-pointer items-center rounded py-1.5 pl-6 pr-2 text-xs text-fg outline-none data-[highlighted]:bg-hover data-[disabled]:opacity-40">
                <S.ItemIndicator className="absolute left-1.5">
                  <Check className="size-3 text-accent" />
                </S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
