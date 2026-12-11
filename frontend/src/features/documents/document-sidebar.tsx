import { useRef } from "react";
import type { DocumentStatus, WorkspaceDocument } from "./document.types";

const statusDisplay: Record<DocumentStatus, { label: string; className: string }> = {
  ready: { label: "Ready", className: "text-brand" },
  processing: { label: "Indexing", className: "text-muted" },
  failed: { label: "Failed", className: "text-error" },
};

type DocumentSidebarProps = {
  documents: readonly WorkspaceDocument[];
  selectedId: string;
  mobileOpen: boolean;
  onSelect: (id: string) => void;
  onUploadPreview: () => void;
};

export function DocumentSidebar({
  documents,
  selectedId,
  mobileOpen,
  onSelect,
  onUploadPreview,
}: DocumentSidebarProps) {
  const listRef = useRef<HTMLDivElement>(null);

  function handleUploadPreview() {
    listRef.current?.scrollTo({ top: 0 });
    onUploadPreview();
  }

  return (
    <aside
      aria-label="Documents"
      className={`min-h-0 min-w-0 flex-col border-b border-line bg-surface md:flex md:w-80 md:shrink-0 md:border-r md:border-b-0 ${mobileOpen ? "flex" : "hidden"}`}
      id="document-sidebar"
    >
      <div className="shrink-0 space-y-3 border-b border-line px-4 py-4 sm:px-5 md:py-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="sr-only text-sm font-semibold md:not-sr-only">Documents</h2>
          <span className="md:ml-auto text-xs text-muted">{documents.length} files</span>
        </div>
        <button
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-action px-3 text-sm font-semibold text-action-ink transition-colors hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onClick={handleUploadPreview}
          type="button"
        >
          <span aria-hidden="true" className="text-lg leading-none">+</span>
          Upload PDF
        </button>
        <p className="text-xs leading-relaxed text-muted">Preview only. Upload adds a sample file.</p>
      </div>

      <div className="max-h-[min(42dvh,24rem)] min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] md:max-h-none md:flex-1" ref={listRef}>
        <ul className="space-y-1 px-3 py-3">
          {documents.map((document) => {
            const current = document.id === selectedId;
            const status = statusDisplay[document.status];

            return (
              <li key={document.id}>
                <button
                  aria-current={current ? "true" : undefined}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand disabled:cursor-not-allowed ${current ? "border-brand/25 bg-brand/10" : "border-transparent enabled:cursor-pointer enabled:hover:bg-workspace"}`}
                  disabled={document.status !== "ready"}
                  onClick={() => onSelect(document.id)}
                  title={document.filename}
                  type="button"
                >
                  <span className="block truncate text-sm font-medium text-ink">{document.filename}</span>
                  <span className={`mt-1 flex items-center gap-1.5 text-xs ${status.className}`}>
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                    {status.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
