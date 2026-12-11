import { withTransaction } from "../db/database.transaction.js";
import { AppError } from "../errors/app.error.js";
import { createUploadingDocument, type DocumentUpload, lockVisibleDocument, scheduleReplacementCleanup } from "./document.repository.js";

export async function startReplacement(document: DocumentUpload & { replacesDocumentId: string }) {
  const { replacesDocumentId, userId } = document;
  await withTransaction(async (client) => {
    const original = await lockVisibleDocument(client, replacesDocumentId, userId);
    if (!original || original.status === "deleting") {
      throw new AppError(404, "Document not found.", "document_not_found");
    }
    if (original.status !== "ready") {
      throw new AppError(409, "Only a ready PDF can be replaced.", "document_not_ready");
    }

    const pending = await client.query(
      `SELECT id FROM public.documents
       WHERE replaces_document_id = $1 AND user_id = $2
         AND is_hidden AND status IN ('uploading', 'queued', 'processing')`,
      [replacesDocumentId, userId],
    );
    if (pending.rowCount) {
      throw new AppError(409, "A replacement is already in progress.", "replacement_in_progress");
    }

    await scheduleReplacementCleanup(client, replacesDocumentId, userId);
    await createUploadingDocument(document, client);
  });
}
