import type { DocumentListEntry, WorkspaceDocument } from "./document.types";

export function reconcileDocumentList(
  rows: readonly DocumentListEntry[],
  uploads: readonly WorkspaceDocument[],
  seenIds: ReadonlySet<string>,
): WorkspaceDocument[] {
  const uploadsByDocumentId = new Map<string, WorkspaceDocument>();
  for (const upload of uploads) {
    if (upload.documentId) uploadsByDocumentId.set(upload.documentId, upload);
  }

  const listedIds = new Set(rows.map(({ documentId }) => documentId));
  const unlistedUploads = uploads.filter(({ documentId }) =>
    !documentId || (!listedIds.has(documentId) && !seenIds.has(documentId)),
  );
  const listedDocuments = rows.map(({
    documentId, filename, status, embeddingModel, sizeBytes, pageCount, chunkCount, indexError, replacement, replacesDocumentId,
  }) => {
    const upload = uploadsByDocumentId.get(documentId);

    return {
      id: upload?.id ?? documentId,
      documentId,
      filename,
      status,
      embeddingModel: embeddingModel ?? upload?.embeddingModel,
      replacement,
      replacesDocumentId,
      upload: {
        sizeBytes: sizeBytes ?? upload?.upload?.sizeBytes,
        pageCount: pageCount ?? undefined,
        chunkCount: chunkCount ?? undefined,
        error: indexError ?? (status === "failed" ? upload?.upload?.error : undefined),
      },
    };
  });

  return [...unlistedUploads, ...listedDocuments];
}
