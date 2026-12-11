import { AppError } from "../errors/app.error.js";

export class PdfExtractionError extends Error {
  constructor(
    public readonly code: "invalid_pdf" | "password_protected" | "no_text",
    message: string,
  ) {
    super(message);
  }
}

type StorageErrorCode =
  | "storage_unavailable"
  | "storage_invalid_url"
  | "storage_invalid_key"
  | "storage_auth_failed"
  | "storage_bucket_missing"
  | "storage_bucket_public"
  | "storage_upload_failed";

export class DocumentStorageError extends Error {
  constructor(public readonly code: StorageErrorCode, message: string) {
    super(message);
  }
}

export class DocumentIndexingError extends Error {
  constructor(
    public readonly documentId: string,
    public readonly code: "embedding_credits_exhausted" | "embedding_failed" | "indexing_failed",
  ) {
    super(code === "embedding_credits_exhausted"
      ? "The PDF was saved, but OpenAI API credits are exhausted. Add API credits before indexing."
      : "The PDF was saved, but its text could not be indexed.");
  }
}

const indexingErrorStatus = {
  embedding_credits_exhausted: 503,
  embedding_failed: 502,
  indexing_failed: 500,
};

export function toDocumentUploadError(cause: unknown): AppError {
  if (cause instanceof PdfExtractionError) {
    return new AppError(422, cause.message, cause.code, { cause });
  }
  if (cause instanceof DocumentIndexingError) {
    return new AppError(indexingErrorStatus[cause.code], cause.message, cause.code, {
      cause,
      documentId: cause.documentId,
    });
  }
  if (cause instanceof DocumentStorageError) {
    const status = cause.code === "storage_upload_failed" ? 502 : 503;
    return new AppError(status, cause.message, cause.code, { cause });
  }

  return new AppError(500, "The PDF could not be processed.", undefined, { cause });
}
