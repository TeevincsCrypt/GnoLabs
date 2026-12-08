"use client";
import * as React from "react";
import { usePathname } from "next/navigation";
import { Toaster } from "sonner";
import { Sidebar, NAV } from "./sidebar";
import { Topbar } from "./topbar";
import { WorkspaceProvider } from "../providers/workspace";
import { WalletProvider } from "../providers/wallet";
import { TooltipProvider } from "../ui/tooltip";

function PageTitle() {
  const pathname = usePathname();
  const current = NAV.find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)));
  return <>{current?.label}</>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <WorkspaceProvider>
        <WalletProvider>
          <div className="flex h-dvh overflow-hidden">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar title={<React.Suspense fallback={null}><PageTitle /></React.Suspense>} />
              <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
            </div>
          </div>
          <Toaster theme="dark" position="bottom-right" toastOptions={{ style: { background: "#18181d", border: "1px solid #24242b", color: "#ececf0", fontSize: 13 } }} />
        </WalletProvider>
      </WorkspaceProvider>
    </TooltipProvider>
  );
}
