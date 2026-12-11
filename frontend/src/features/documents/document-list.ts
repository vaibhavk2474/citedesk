import type { DocumentListEntry, WorkspaceDocument } from "./document.types";

export function reconcileDocumentList(
  rows: readonly DocumentListEntry[],
  uploads: readonly WorkspaceDocument[],
): WorkspaceDocument[] {
  const uploadsByDocumentId = new Map<string, WorkspaceDocument>();
  for (const upload of uploads) {
    if (upload.documentId) uploadsByDocumentId.set(upload.documentId, upload);
  }

  const listedIds = new Set(rows.map(({ documentId }) => documentId));
  const unlistedUploads = uploads.filter(({ documentId }) => !documentId || !listedIds.has(documentId));
  const listedDocuments = rows.map(({ documentId, filename, status, embeddingModel }) => {
    const upload = uploadsByDocumentId.get(documentId);

    return {
      id: upload?.id ?? documentId,
      documentId,
      filename,
      status: status === "processing" ? upload?.status ?? status : status,
      embeddingModel: embeddingModel ?? upload?.embeddingModel,
      upload: upload?.upload,
    };
  });

  return [...unlistedUploads, ...listedDocuments];
}
