import type { ReactNode } from "react";
import { CiteDeskWordmark } from "@/components/ui/citedesk-wordmark";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-end px-5 sm:px-8">
        <ThemeToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pt-4 pb-16 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-7 text-center">
            <CiteDeskWordmark href="/sign-in" />
          </div>
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-9">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
