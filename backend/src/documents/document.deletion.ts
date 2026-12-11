import { AppError } from "../errors/app.error.js";
import { DocumentStorageError } from "./document.errors.js";
import { beginDocumentDeletion, finishDocumentDeletion } from "./document.repository.js";
import { removePdf } from "./document.storage.js";

export async function deleteOwnedDocument(userId: string, documentId: string): Promise<"deleted" | "deleting"> {
  const document = await beginDocumentDeletion(documentId, userId);
  if (!document) {
    throw new AppError(404, "Document not found.", "document_not_found");
  }
  if (document.deferred) return "deleting";

  try {
    await removePdf(document.storageKey);
  } catch (cause) {
    const message = cause instanceof DocumentStorageError && cause.code === "storage_versioning_enabled"
      ? cause.message
      : "The PDF could not be removed from storage. Retry deletion to finish.";
    throw new AppError(502, message, "document_delete_pending", { cause, documentId });
  }

  try {
    await finishDocumentDeletion(documentId, userId);
  } catch (cause) {
    throw new AppError(500, "The PDF was removed from storage. Retry deletion to clear its index.", "document_delete_pending", {
      cause,
      documentId,
    });
  }
  return "deleted";
}
