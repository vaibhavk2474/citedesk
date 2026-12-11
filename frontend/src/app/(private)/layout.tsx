import type { ReactNode } from "react";
import { CiteDeskWordmark } from "@/components/ui/citedesk-wordmark";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-line bg-surface">
        <div className="flex h-16 items-center justify-between px-5 sm:px-8">
          <CiteDeskWordmark href="/workspace" />
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="grid size-10 place-items-center rounded-full bg-brand/10 text-sm font-semibold text-brand">
              <span aria-hidden="true">U</span>
              <span className="sr-only">Profile placeholder</span>
            </span>
          </div>
        </div>
      </header>
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  );
}
