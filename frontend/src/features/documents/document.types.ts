export type DocumentListStatus = "uploading" | "queued" | "processing" | "ready" | "failed" | "deleting";
export type DocumentStatus = DocumentListStatus | "unknown";

export type DocumentReplacement = {
  documentId: string;
  filename: string;
  status: "uploading" | "queued" | "processing" | "failed";
  error: string | null;
};

export function hasPendingReplacement(replacement: DocumentReplacement | null | undefined): boolean {
  return Boolean(replacement && replacement.status !== "failed");
}

export type DocumentListEntry = {
  documentId: string;
  filename: string;
  status: DocumentListStatus;
  embeddingModel: string | null;
  sizeBytes: number | null;
  pageCount: number | null;
  chunkCount: number | null;
  indexError: string | null;
  deletionScheduled: boolean;
  replacesDocumentId: string | null;
  replacement: DocumentReplacement | null;
  createdAt: string;
  updatedAt: string;
};

export type QueuedDocumentUpload = {
  documentId: string;
  filename: string;
  sizeBytes: number;
};

type UploadDetails = {
  sizeBytes?: number;
  pageCount?: number;
  chunkCount?: number;
  error?: string;
};

export type WorkspaceDocument = {
  id: string;
  documentId?: string;
  filename: string;
  status: DocumentStatus;
  embeddingModel?: string | null;
  replacesDocumentId?: string | null;
  replacement?: DocumentReplacement | null;
  upload?: UploadDetails;
};
