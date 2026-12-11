import { type RefObject, useEffect, useRef } from "react";
import { DocumentStatus } from "./document-status";
import type { WorkspaceDocument } from "./document.types";

type DocumentSidebarProps = {
  documents: readonly WorkspaceDocument[];
  selectedId: string | null;
  loading: boolean;
  error?: string;
  notice?: string;
  mobileOpen: boolean;
  onReload: () => void;
  onSelect: (id: string) => void;
  onUpload: () => void;
  onShowDetails: (id: string) => void;
  uploadButtonRef: RefObject<HTMLButtonElement | null>;
};

export function DocumentSidebar({
  documents,
  selectedId,
  loading,
  error,
  notice,
  mobileOpen,
  onReload,
  onSelect,
  onUpload,
  onShowDetails,
  uploadButtonRef,
}: DocumentSidebarProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const newestDocumentId = documents[0]?.id;

  useEffect(() => {
    if (newestDocumentId) listRef.current?.scrollTo({ top: 0 });
  }, [newestDocumentId]);

  return (
    <aside
      aria-label="Documents"
      className={`min-h-0 min-w-0 flex-col border-b border-line bg-surface md:flex md:w-80 md:shrink-0 md:border-r md:border-b-0 ${mobileOpen ? "flex max-md:flex-1" : "hidden"}`}
      id="document-sidebar"
    >
      <div className="shrink-0 space-y-3 border-b border-line px-4 py-4 sm:px-5 md:py-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="sr-only text-sm font-semibold md:not-sr-only">Documents</h2>
          {documents.length > 0 && <span className="text-xs text-muted md:ml-auto">{documents.length} files</span>}
          {!error && (
            <button
              className="rounded text-xs font-medium text-brand enabled:cursor-pointer enabled:hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:text-muted"
              disabled={loading}
              onClick={onReload}
              type="button"
            >
              Refresh
            </button>
          )}
        </div>
        <button
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-action px-3 text-sm font-semibold text-action-ink transition-colors hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onClick={onUpload}
          ref={uploadButtonRef}
          type="button"
        >
          <span aria-hidden="true" className="text-lg leading-none">+</span>
          Upload PDF
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]" ref={listRef}>
        {notice && <p className="px-5 pt-3 text-sm text-muted" role="status">{notice}</p>}
        {loading && <p className="px-5 pt-4 text-sm text-muted" role="status">Loading documents…</p>}
        {error && (
          <div className="m-3 rounded-xl border border-error/25 bg-error/5 p-3 text-sm">
            <p className="text-error" role="alert">{error}</p>
            <button
              className="mt-2 min-h-9 cursor-pointer rounded-lg px-2 font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"
              onClick={onReload}
              type="button"
            >
              Retry
            </button>
          </div>
        )}
        {!loading && !error && documents.length === 0 && (
          <p className="px-5 py-4 text-sm text-muted">No PDFs yet. Upload one to get started.</p>
        )}
        <ul className="space-y-1 px-3 py-3">
          {documents.map((document) => {
            const current = document.id === selectedId;

            return (
              <li
                className={`flex min-w-0 items-center gap-1 rounded-xl border pr-1.5 transition-colors ${current ? "border-brand/25 bg-brand/10 hover:bg-brand/15" : "border-transparent hover:bg-workspace"}`}
                key={document.id}
              >
                <button
                  aria-current={current ? "true" : undefined}
                  className="min-w-0 flex-1 rounded-lg px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand disabled:cursor-not-allowed enabled:cursor-pointer"
                  disabled={document.status !== "ready"}
                  onClick={() => onSelect(document.id)}
                  title={document.filename}
                  type="button"
                >
                  <span className="block truncate text-sm font-medium text-ink">{document.filename}</span>
                  <span className="mt-1 block">
                    <DocumentStatus document={document} />
                  </span>
                </button>
                <button
                  aria-label={`Details for ${document.filename}`}
                  className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-lg leading-none text-muted focus-visible:outline-2 focus-visible:outline-brand"
                  onClick={() => onShowDetails(document.id)}
                  title="Document details"
                  type="button"
                >
                  <span aria-hidden="true">⋯</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
