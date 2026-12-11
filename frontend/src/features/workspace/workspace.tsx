"use client";

import { useEffect, useRef, useState } from "react";
import { ChatPanel } from "@/features/chat/chat-panel";
import type { ChatTurn } from "@/features/chat/chat.types";
import { useDocumentChat } from "@/features/chat/use-document-chat";
import { DocumentDetailsDialog } from "@/features/documents/document-details-dialog";
import { reconcileDocumentList } from "@/features/documents/document-list";
import { DocumentSidebar } from "@/features/documents/document-sidebar";
import { DocumentUploadDialog } from "@/features/documents/document-upload-dialog";
import { uploadDocument } from "@/features/documents/document.api";
import type { WorkspaceDocument } from "@/features/documents/document.types";
import { useDocumentList } from "@/features/documents/use-document-list";
import { ApiError } from "@/lib/api/api-client";

type WorkspaceDialog = { type: "upload" } | { type: "details"; id: string };
const emptyConversation: readonly ChatTurn[] = [];

export function Workspace({ userId }: { userId?: string }) {
  const documentList = useDocumentList(userId);
  const chat = useDocumentChat(userId);
  const [uploads, setUploads] = useState<WorkspaceDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dialog, setDialog] = useState<WorkspaceDialog | null>(null);
  const [uploadNotice, setUploadNotice] = useState("");
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const nextUpload = useRef(1);
  const inFlight = useRef(false);
  const documents = reconcileDocumentList(documentList.rows, uploads);
  const selectedDocument = documents.find(({ id, status }) => id === selectedId && status === "ready")
    ?? documents.find(({ status }) => status === "ready");
  const activeId = selectedDocument?.id ?? null;
  const documentId = selectedDocument?.documentId;
  const turns = (documentId && chat.conversations[documentId]) || emptyConversation;
  const detailsDocument = dialog?.type === "details" ? documents.find(({ id }) => id === dialog.id) : undefined;
  const uploading = uploads.some(({ status }) => status === "processing");

  useEffect(() => {
    if (selectedId !== activeId) setSelectedId(activeId);
  }, [activeId, selectedId]);

  function selectDocument(id: string) {
    setSelectedId(id);
    const toggle = mobileToggle.current;
    if (mobileOpen && toggle?.getClientRects().length) requestAnimationFrame(() => toggle.focus());
    setMobileOpen(false);
  }

  async function startUpload(file: File) {
    if (!userId || inFlight.current) return;
    inFlight.current = true;

    const id = `upload-${nextUpload.current++}`;
    const pending: WorkspaceDocument = {
      id,
      filename: file.name,
      status: "processing",
      upload: { sizeBytes: file.size },
    };
    setUploads((current) => [pending, ...current]);
    setDialog(null);
    setUploadNotice(`Uploading and indexing ${file.name}.`);

    try {
      const upload = await uploadDocument(userId, file);
      const { filename, documentId, embeddingModel, ...details } = upload;
      setUploads((current) => current.map((document) =>
        document.id === id ? { id, documentId, filename, embeddingModel, status: "ready", upload: details } : document,
      ));
      setSelectedId((current) => current || id);
      setUploadNotice(`${filename} is ready.`);
      documentList.reload();
    } catch (error) {
      const failure = error instanceof ApiError ? error : undefined;
      const confirmed = Boolean(failure?.documentId)
        || (failure?.status !== undefined && failure.status >= 400 && failure.status < 500)
        || failure?.code === "embedding_unavailable";
      const message = failure?.message ?? "The upload could not be confirmed.";
      const details = confirmed ? message : `${message} Check the backend before uploading this PDF again.`;
      setUploads((current) => current.map((document) =>
        document.id === id ? {
          ...pending,
          status: confirmed ? "failed" : "unknown",
          documentId: failure?.documentId,
          upload: { sizeBytes: file.size, error: details },
        } : document,
      ));
      setUploadNotice(confirmed ? `Upload failed for ${file.name}.` : `Upload status unknown for ${file.name}.`);
      if (failure?.documentId) documentList.reload();
    } finally {
      inFlight.current = false;
    }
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
        hasUser={Boolean(userId)}
        loading={documentList.loading}
        mobileOpen={mobileOpen}
        onReload={documentList.reload}
        onSelect={selectDocument}
        onShowDetails={(id) => setDialog({ type: "details", id })}
        onUpload={() => setDialog({ type: "upload" })}
        selectedId={activeId}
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
          unavailableMessage={userId ? undefined : "Open /workspace?userId=YOUR_USER_UUID before uploading."}
          uploading={uploading}
        />
      )}
      {detailsDocument && (
        <DocumentDetailsDialog
          document={detailsDocument}
          onClose={() => setDialog(null)}
          onOpenDocument={() => {
            setDialog(null);
            selectDocument(detailsDocument.id);
          }}
        />
      )}
    </div>
  );
}
