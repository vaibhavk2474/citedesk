import { randomUUID } from "node:crypto";
import { withTransaction } from "../db/database.transaction.js";
import { AppError } from "../errors/app.error.js";
import { enqueueDocumentIndex } from "./document.jobs.js";
import { startReplacement } from "./document.replacement.js";
import { createUploadingDocument } from "./document.repository.js";
import { getPrivateDocumentBucket, uploadPdf } from "./document.storage.js";

export async function saveDocumentUpload(userId: string, filename: string, bytes: Buffer, replacesDocumentId?: string) {
  const bucket = await getPrivateDocumentBucket();
  const documentId = randomUUID();
  const storageKey = `${userId}/${documentId}.pdf`;
  const document = { id: documentId, userId, filename, storageKey, sizeBytes: bytes.length };
  if (replacesDocumentId) await startReplacement({ ...document, replacesDocumentId });
  else await createUploadingDocument(document);

  try {
    await withTransaction(async (client) => {
      // Keep deletion and recovery from overtaking the bounded Storage upload.
      const document = await client.query(
        "SELECT id FROM public.documents WHERE id = $1 AND user_id = $2 AND status = 'uploading' FOR UPDATE",
        [documentId, userId],
      );
      if (document.rowCount !== 1) {
        throw new AppError(409, "This upload is no longer active.", "document_upload_cancelled", { documentId });
      }
      await uploadPdf(bucket, storageKey, bytes);
      await enqueueDocumentIndex(client, documentId);
    });
  } catch (cause) {
    if (cause instanceof AppError) throw cause;
    // Storage may have accepted the object before the connection failed. The worker reconciles it.
    throw new AppError(502, "The upload could not be confirmed. CiteDesk will check Storage.", "document_upload_pending", {
      cause,
      documentId,
    });
  }

  return { documentId };
}
