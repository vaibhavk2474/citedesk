"use client";

import { useEffect, useRef, useState } from "react";
import { ChatPanel } from "@/features/chat/chat-panel";
import type { ChatTurn } from "@/features/chat/chat.types";
import { useDocumentChat } from "@/features/chat/use-document-chat";
import { DocumentDetailsDialog } from "@/features/documents/document-details-dialog";
import { reconcileDocumentList } from "@/features/documents/document-list";
import { DocumentSidebar } from "@/features/documents/document-sidebar";
import { DocumentUploadDialog } from "@/features/documents/document-upload-dialog";
import { deletePdf, replacePdf, uploadDocument } from "@/features/documents/document.api";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import { useDocumentList } from "@/features/documents/use-document-list";
import { ApiError } from "@/lib/api/api-client";

type WorkspaceDialog = { type: "upload" } | { type: "details" | "replace"; id: string };
const emptyConversation: readonly ChatTurn[] = [];

export function Workspace() {
  const documentList = useDocumentList();
  const chat = useDocumentChat();
  const [uploads, setUploads] = useState<WorkspaceDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dialog, setDialog] = useState<WorkspaceDialog | null>(null);
  const [uploadNotice, setUploadNotice] = useState("");
  const [deleteNotice, setDeleteNotice] = useState("");
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const nextUpload = useRef(1);
  const handledReplacements = useRef(new Set<string>());
  const inFlight = useRef(false);
  const documents = reconcileDocumentList(documentList.rows, uploads, documentList.seenIds);
  const selectedDocument = documents.find(({ documentId, status }) => documentId === selectedId && status === "ready")
    ?? documents.find(({ replacesDocumentId, status }) =>
      selectedId !== null && replacesDocumentId === selectedId && status === "ready",
    )
    ?? documents.find(({ status }) => status === "ready");
  const activeId = selectedDocument?.id ?? null;
  const documentId = selectedDocument?.documentId;
  const turns = (documentId && chat.conversations[documentId]) || emptyConversation;
  const detailsDocument = dialog?.type === "details" ? documents.find(({ id }) => id === dialog.id) : undefined;
  const replacementTarget = dialog?.type === "replace" ? documents.find(({ id }) => id === dialog.id) : undefined;
  const replacementDocumentId = replacementTarget?.documentId;
  const uploading = uploads.some(({ status, documentId }) => status === "uploading" && !documentId);

  useEffect(() => {
    if (selectedId !== (documentId ?? null)) setSelectedId(documentId ?? null);
  }, [documentId, selectedId]);

  const { discardConversation } = chat;
  const { rows, seenIds } = documentList;
  useEffect(() => {
    for (const row of rows) {
      const originalId = row.replacesDocumentId;
      if (!originalId || row.status !== "ready" || !seenIds.has(originalId)
        || handledReplacements.current.has(row.documentId)) continue;
      handledReplacements.current.add(row.documentId);
      discardConversation(originalId);
      setUploads((current) => current.filter((document) => document.documentId !== originalId));
    }
  }, [discardConversation, rows, seenIds]);

  function selectDocument(id: string) {
    setSelectedId(documents.find((document) => document.id === id)?.documentId ?? null);
    const toggle = mobileToggle.current;
    if (mobileOpen && toggle?.getClientRects().length) requestAnimationFrame(() => toggle.focus());
    setMobileOpen(false);
  }

  async function startUpload(file: File) {
    if (inFlight.current) return;
    inFlight.current = true;

    const id = `upload-${nextUpload.current++}`;
    const pending: WorkspaceDocument = {
      id,
      filename: file.name,
      status: "uploading",
      upload: { sizeBytes: file.size },
    };
    setUploads((current) => [pending, ...current]);
    setDialog(null);
    setUploadNotice(`Uploading ${file.name}.`);

    try {
      const upload = await uploadDocument(file);
      const { filename, documentId, sizeBytes } = upload;
      setUploads((current) => current.map((document) =>
        document.id === id ? { id, documentId, filename, status: "queued", upload: { sizeBytes } } : document,
      ));
      setUploadNotice(`${filename} was queued for indexing.`);
      documentList.reload();
    } catch (error) {
      const failure = error instanceof ApiError ? error : undefined;
      if (failure?.code === "document_upload_cancelled") {
        setUploads((current) => current.filter((document) => document.id !== id));
        setUploadNotice(`Upload cancelled for ${file.name}.`);
        documentList.reload();
        return;
      }
      const pendingUpload = failure?.code === "document_upload_pending";
      const confirmed = Boolean(failure?.documentId)
        || (failure?.status !== undefined && failure.status >= 400 && failure.status < 500)
        || failure?.code === "embedding_unavailable";
      const message = failure?.message ?? "The upload could not be confirmed.";
      const details = confirmed ? message : `${message} Check the backend before uploading this PDF again.`;
      setUploads((current) => current.map((document) =>
        document.id === id ? {
          ...pending,
          status: pendingUpload ? "uploading" : confirmed ? "failed" : "unknown",
          documentId: failure?.documentId,
          upload: { sizeBytes: file.size, error: details },
        } : document,
      ));
      setUploadNotice(confirmed && !pendingUpload ? `Upload failed for ${file.name}.` : `Checking the upload for ${file.name}.`);
      if (failure?.documentId || !confirmed) documentList.reload();
    } finally {
      inFlight.current = false;
    }
  }

  async function startReplacement(id: string, file: File) {
    if (inFlight.current) throw new Error("Wait for the current upload to finish.");
    inFlight.current = true;
    try {
      await replacePdf(id, file);
      setDialog(null);
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "document_upload_pending") throw error;
      setDialog(null);
    } finally {
      inFlight.current = false;
      documentList.reload();
    }
  }

  async function removeDocument(id: string) {
    setDeleteNotice("");
    try {
      const status = await deletePdf(id);
      if (status === "deleting") {
        markDeletionPending(id);
        setDialog(null);
        setDeleteNotice("Deletion scheduled.");
        documentList.reload();
        return;
      }
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "document_not_found") {
        if (error instanceof ApiError && error.code === "document_delete_pending") {
          markDeletionPending(id);
        }
        documentList.reload();
        throw error;
      }
    }

    chat.discardConversation(id);
    documentList.remove(id);
    setUploads((current) => current.filter((document) => document.documentId !== id));
    setDialog(null);
    setDeleteNotice("PDF deleted.");
    documentList.reload();
    requestAnimationFrame(() => {
      const upload = uploadButton.current;
      if (upload?.getClientRects().length) upload.focus();
      else mobileToggle.current?.focus();
    });
  }

  function markDeletionPending(id: string) {
    documentList.markDeleting(id);
    setUploads((current) => current.map((document) =>
      document.documentId === id ? { ...document, status: "deleting" } : document,
    ));
    chat.discardConversation(id);
  }

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="shrink-0 border-b border-line bg-surface px-4 py-2 md:hidden">
        <button
          aria-controls="document-sidebar"
          aria-expanded={mobileOpen}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          onClick={() => setMobileOpen((open) => !open)}
          ref={mobileToggle}
          type="button"
        >
          Documents
          <span aria-hidden="true" className={`size-1.5 border-r border-b border-current ${mobileOpen ? "rotate-225" : "rotate-45"}`} />
        </button>
      </div>

      <DocumentSidebar
        documents={documents}
        error={documentList.error}
        loading={documentList.loading}
        mobileOpen={mobileOpen}
        notice={deleteNotice}
        onReload={documentList.reload}
        onSelect={selectDocument}
        onShowDetails={(id) => setDialog({ type: "details", id })}
        onUpload={() => setDialog({ type: "upload" })}
        selectedId={activeId}
        uploadButtonRef={uploadButton}
      />

      <div className={`min-h-0 min-w-0 flex-1 ${mobileOpen ? "hidden md:block" : ""}`}>
        <ChatPanel
          document={selectedDocument}
          key={documentId ?? "no-document"}
          onAsk={chat.sendQuestion}
          onRetry={chat.retryQuestion}
          turns={turns}
        />
      </div>
      <p className="sr-only" role="status">{uploadNotice}</p>

      {dialog?.type === "upload" && (
        <DocumentUploadDialog
          onClose={() => setDialog(null)}
          onUpload={startUpload}
          uploading={uploading}
        />
      )}
      {replacementTarget && replacementDocumentId && (
        <DocumentUploadDialog
          key={replacementDocumentId}
          onClose={() => setDialog(null)}
          onUpload={(file) => startReplacement(replacementDocumentId, file)}
          replacementFor={replacementTarget.filename}
          uploading={uploading}
        />
      )}
      {detailsDocument && (
        <DocumentDetailsDialog
          document={detailsDocument}
          key={detailsDocument.id}
          onClose={() => setDialog(null)}
          onDelete={removeDocument}
          onReplace={() => setDialog({ type: "replace", id: detailsDocument.id })}
          onOpenDocument={() => {
            setDialog(null);
            selectDocument(detailsDocument.id);
          }}
        />
      )}
    </div>
  );
}
