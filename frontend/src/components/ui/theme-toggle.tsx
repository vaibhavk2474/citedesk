"use client";

import { themeStorageKey } from "@/lib/theme";

export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const current = root.dataset.theme
      ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;

    try {
      localStorage.setItem(themeStorageKey, next);
    } catch {
      // The theme still works for this page when storage is unavailable.
    }
  }

  return (
    <button
      aria-label="Toggle light or dark theme"
      className="grid size-11 cursor-pointer place-items-center rounded-full border border-line bg-surface text-xl leading-none text-brand transition-colors hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      onClick={toggleTheme}
      title="Toggle light or dark theme"
      type="button"
    >
      <span aria-hidden="true" className="[display:var(--theme-sun)]">☀︎</span>
      <span aria-hidden="true" className="[display:var(--theme-moon)]">☾</span>
    </button>
  );
}
