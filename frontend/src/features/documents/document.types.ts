export type DocumentListStatus = "ready" | "processing" | "failed";
export type DocumentStatus = DocumentListStatus | "unknown";

export type DocumentListEntry = {
  documentId: string;
  filename: string;
  status: DocumentListStatus;
  embeddingModel: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReadyDocumentUpload = {
  documentId: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  chunkCount: number;
  embeddingModel: string;
};

type UploadDetails = {
  sizeBytes: number;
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
  upload?: UploadDetails;
};
