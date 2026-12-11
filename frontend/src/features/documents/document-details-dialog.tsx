import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { DocumentStatus } from "./document-status";
import { hasPendingReplacement, type WorkspaceDocument } from "./document.types";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

type DocumentDetailsDialogProps = {
  document: WorkspaceDocument;
  onClose: () => void;
  onOpenDocument: () => void;
  onReplace: () => void;
  onDelete: (documentId: string) => Promise<void>;
};

export function DocumentDetailsDialog({ document, onClose, onOpenDocument, onReplace, onDelete }: DocumentDetailsDialogProps) {
  const { upload } = document;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const cancelButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const canDelete = Boolean(document.documentId);

  useEffect(() => {
    if (confirmDelete) cancelButton.current?.focus();
  }, [confirmDelete]);

  async function confirmDeletion() {
    if (!document.documentId || !canDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await onDelete(document.documentId);
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : "The deletion could not be confirmed.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal closeDisabled={deleting} onClose={onClose} title="Document details">
      <p className="text-sm font-semibold wrap-anywhere">{document.filename}</p>
      <dl className="mt-4 divide-y divide-line rounded-xl border border-line px-3 text-sm">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-muted">Status</dt>
          <dd><DocumentStatus document={document} /></dd>
        </div>
        {upload?.sizeBytes !== undefined && (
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
      {document.replacement && (
        <p className="mt-4 text-sm wrap-anywhere text-muted" role="status">
          {document.replacement.status === "failed"
            ? `${document.replacement.error ?? "The replacement could not be indexed."} The current PDF is still active.`
            : `Chat uses the current PDF until ${document.replacement.filename} is ready.`}
        </p>
      )}
      {confirmDelete ? (
        <div className="mt-4 space-y-3 rounded-xl border border-error/30 bg-error/5 p-3">
          <p className="text-sm font-semibold">Permanently delete this PDF?</p>
          <p className="text-sm text-muted">This removes the file and its search index.</p>
          {deleteError && <p className="text-sm text-error" role="alert">{deleteError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className="min-h-11 rounded-lg px-3 text-sm font-semibold enabled:cursor-pointer enabled:hover:bg-workspace focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50"
              disabled={deleting}
              onClick={() => {
                setConfirmDelete(false);
                setDeleteError("");
                requestAnimationFrame(() => deleteButton.current?.focus());
              }}
              ref={cancelButton}
              type="button"
            >
              Cancel
            </button>
            <button
              className="min-h-11 rounded-lg border border-error/40 px-3 text-sm font-semibold text-error enabled:cursor-pointer enabled:hover:bg-error/10 focus-visible:outline-2 focus-visible:outline-error disabled:opacity-50"
              disabled={deleting || !canDelete}
              onClick={() => void confirmDeletion()}
              type="button"
            >
              {deleting ? "Deleting…" : deleteError ? "Retry deletion" : "Delete permanently"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {document.status === "ready" && (
            <button
              className="min-h-11 cursor-pointer rounded-xl bg-action px-4 text-sm font-semibold text-action-ink hover:bg-action/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              onClick={onOpenDocument}
              type="button"
            >
              Open document
            </button>
          )}
          {document.status === "ready" && document.documentId && !hasPendingReplacement(document.replacement) && (
            <button
              className="min-h-11 cursor-pointer rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"
              onClick={onReplace}
              type="button"
            >
              {document.replacement?.status === "failed" ? "Retry replacement" : "Replace PDF"}
            </button>
          )}
          {canDelete && (
            <button
              className="min-h-11 cursor-pointer rounded-lg px-3 text-sm font-semibold text-error hover:bg-error/10 focus-visible:outline-2 focus-visible:outline-error"
              onClick={() => setConfirmDelete(true)}
              ref={deleteButton}
              type="button"
            >
              {document.status === "deleting" ? "Finish deletion" : "Delete PDF"}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
