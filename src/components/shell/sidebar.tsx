"use client";
import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Bug, Hammer, LayoutDashboard, Rocket, ScanSearch, Settings, ShieldCheck } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { Tip } from "../ui/tooltip";

export const NAV = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/forge", label: BRAND.forge, icon: Hammer },
  { href: "/lens", label: BRAND.lens, icon: ScanSearch },
  { href: "/debugger", label: "Debugger", icon: Bug },
  { href: "/security", label: "Security", icon: ShieldCheck },
  { href: "/deployments", label: "Deployments", icon: Rocket },
  { href: "/docs", label: "Documentation", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Brand mark: a brown-black tile with an open "G" arc. Pass a text color for the tile. */
export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill={inverted ? "#ffffff" : "currentColor"} />
      <path
        d="M22.2 11.2a8 8 0 1 0 1.3 6.3h-7"
        fill="none"
        stroke={inverted ? "#150b14" : "#ffffff"}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavLinks({ pathname }: { pathname: string | null }) {
  const active = (href: string) => pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));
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
                "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors",
                active(item.href) ? "bg-ink text-white shadow-sm" : "text-muted hover:bg-hover hover:text-fg",
              )}
            >
              <Icon className="size-4 shrink-0" />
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
    <aside className="flex h-full w-[56px] shrink-0 flex-col border-r border-border bg-surface lg:w-[216px]">
      <Link href="/" className="flex h-14 items-center gap-2.5 border-b border-border px-3.5">
        <Logo className="size-7 shrink-0 text-ink" />
        <div className="hidden min-w-0 lg:block">
          <div className="text-[14px] font-bold leading-tight tracking-tight">{BRAND.product}</div>
          <div className="truncate text-[10px] leading-tight text-subtle">{BRAND.tagline}</div>
        </div>
      </Link>
      <nav className="flex flex-1 flex-col gap-1 p-2.5" aria-label="Main">
        <Suspense fallback={<NavLinks pathname={null} />}>
          <ActiveNavLinks />
        </Suspense>
      </nav>
      <div className="hidden border-t border-border px-3 py-2.5 text-[10px] leading-snug text-subtle lg:block">{BRAND.disclaimer}</div>
    </aside>
  );
}
