import type { ReactNode } from "react";
import { CiteDeskWordmark } from "@/components/ui/citedesk-wordmark";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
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
      <main>{children}</main>
    </div>
  );
}
