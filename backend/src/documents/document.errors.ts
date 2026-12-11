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
  | "storage_versioning_enabled"
  | "storage_delete_failed"
  | "storage_download_failed"
  | "storage_upload_failed";

export class DocumentStorageError extends Error {
  constructor(public readonly code: StorageErrorCode, message: string) {
    super(message);
  }
}

export function toDocumentUploadError(cause: unknown): AppError {
  if (cause instanceof AppError) return cause;
  if (cause instanceof PdfExtractionError) {
    return new AppError(422, cause.message, cause.code, { cause });
  }
  if (cause instanceof DocumentStorageError) {
    const status = cause.code === "storage_upload_failed" ? 502 : 503;
    return new AppError(status, cause.message, cause.code, { cause });
  }

  return new AppError(500, "The PDF could not be processed.", undefined, { cause });
}
