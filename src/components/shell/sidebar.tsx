"use client";
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Bug, Hammer, LayoutDashboard, Rocket, ScanSearch, Settings, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Tip } from "../ui/tooltip";

export const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/forge", label: BRAND.forge, icon: Hammer },
  { href: "/lens", label: BRAND.lens, icon: ScanSearch },
  { href: "/debugger", label: "Debugger", icon: Bug },
  { href: "/security", label: "Security", icon: ShieldCheck },
  { href: "/deployments", label: "Deployments", icon: Rocket },
  { href: "/docs", label: "Documentation", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16.5 8.2A5 5 0 1 0 17 13h-4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function NavLinks({ pathname }: { pathname: string | null }) {
  const active = (href: string) => pathname !== null && (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  return (
    <>
      {NAV.map((item, i) => {
          const Icon = item.icon;
          const link = (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active(item.href) ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors",
                active(item.href) ? "bg-hover text-fg" : "text-muted hover:bg-hover/60 hover:text-fg",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active(item.href) && "text-accent")} />
              <span className="hidden truncate lg:inline">{item.label}</span>
            </Link>
          );
          return (
            <div key={item.href} className={cn(i === 6 && "mt-auto")}>
              <div className="lg:hidden">
                <Tip content={item.label} side="right">
                  {link}
                </Tip>
              </div>
              <div className="hidden lg:block">{link}</div>
            </div>
          );
        })}
    </>
  );
}

function ActiveNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export function Sidebar() {
  return (
    <aside className="flex h-full w-[52px] shrink-0 flex-col border-r border-border bg-surface lg:w-[208px]">
      <Link href="/" className="flex h-12 items-center gap-2.5 border-b border-border px-3.5">
        <Logo className="size-6 shrink-0 text-accent" />
        <div className="hidden min-w-0 lg:block">
          <div className="text-[13px] font-semibold leading-tight tracking-tight">{BRAND.product}</div>
          <div className="truncate text-[10px] leading-tight text-subtle">{BRAND.tagline}</div>
        </div>
      </Link>
      <nav className="flex flex-1 flex-col gap-0.5 p-2" aria-label="Main">
        <Suspense fallback={<NavLinks pathname={null} />}>
          <ActiveNavLinks />
        </Suspense>
      </nav>
      <div className="hidden border-t border-border px-3 py-2.5 text-[10px] leading-snug text-subtle lg:block">{BRAND.disclaimer}</div>
    </aside>
  );
}
