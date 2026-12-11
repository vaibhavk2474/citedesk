import { Modal } from "@/components/ui/modal";
import { DocumentStatus } from "./document-status";
import type { WorkspaceDocument } from "./document.types";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

type DocumentDetailsDialogProps = {
  document: WorkspaceDocument;
  onClose: () => void;
  onOpenDocument: () => void;
};

export function DocumentDetailsDialog({ document, onClose, onOpenDocument }: DocumentDetailsDialogProps) {
  const { upload } = document;

  return (
    <Modal onClose={onClose} title="Document details">
      <p className="text-sm font-semibold wrap-anywhere">{document.filename}</p>
      <dl className="mt-4 divide-y divide-line rounded-xl border border-line px-3 text-sm">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-muted">Status</dt>
          <dd><DocumentStatus document={document} /></dd>
        </div>
        {upload && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-muted">Size</dt>
            <dd>{formatSize(upload.sizeBytes)}</dd>
          </div>
        )}
        {upload?.pageCount !== undefined && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-muted">Pages</dt>
            <dd>{upload.pageCount}</dd>
          </div>
        )}
        {document.embeddingModel && (
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="shrink-0 text-muted">Embedding model</dt>
            <dd className="min-w-0 text-right wrap-anywhere">{document.embeddingModel}</dd>
          </div>
        )}
      </dl>
      {upload?.error && <p className="mt-4 rounded-xl border border-error/25 bg-error/5 px-3 py-2.5 text-sm leading-relaxed text-error">{upload.error}</p>}
      {document.status === "ready" && (
        <button
          className="mt-4 min-h-11 cursor-pointer rounded-xl bg-action px-4 text-sm font-semibold text-action-ink hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onClick={onOpenDocument}
          type="button"
        >
          Open document
        </button>
      )}
    </Modal>
  );
}
