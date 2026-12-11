import type { ReactNode } from "react";
import { CiteDeskWordmark } from "@/components/ui/citedesk-wordmark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { AccountMenu } from "@/features/auth/account-menu";
import { SessionGate } from "@/features/auth/session-gate";

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-line bg-surface">
        <div className="flex h-16 items-center justify-between px-5 sm:px-8">
          <CiteDeskWordmark />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className="min-h-0 flex-1"><SessionGate>{children}</SessionGate></main>
    </div>
  );
}
