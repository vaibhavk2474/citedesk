import { getMissingEmbeddingKey } from "../embeddings/embedding.service.js";
import type { Response } from "express";
import { AppError } from "../errors/app.error.js";
import type { UserRequestHandler } from "../middleware/request-user.middleware.js";
import { deleteOwnedDocument } from "./document.deletion.js";
import { toDocumentUploadError } from "./document.errors.js";
import { listOwnedDocuments } from "./document.repository.js";
import { saveDocumentUpload } from "./document.service.js";
import type { DocumentIdHandler, PdfUploadHandler, ReplacementUploadHandler } from "./document.validation.js";

export const deleteDocument: DocumentIdHandler = async (_request, response) => {
  const { userId, documentId } = response.locals;
  const status = await deleteOwnedDocument(userId, documentId);
  if (status === "deleting") {
    response.status(202).json({ status });
    return;
  }
  response.status(204).end();
};

export const listDocuments: UserRequestHandler = async (_request, response) => {
  const documents = await listOwnedDocuments(response.locals.userId).catch((cause: unknown) => {
    throw new AppError(500, "Documents could not be loaded.", "document_list_failed", { cause });
  });
  response.status(200).json({ documents });
};

export const uploadDocument: PdfUploadHandler = async (_request, response) => {
  await sendQueuedUpload(response, response.locals.userId, response.locals.pdfFile);
};

export const replaceDocument: ReplacementUploadHandler = async (_request, response) => {
  const { userId, pdfFile, documentId } = response.locals;
  await sendQueuedUpload(response, userId, pdfFile, documentId);
};

async function sendQueuedUpload(response: Response, userId: string, pdfFile: Express.Multer.File, replacesDocumentId?: string) {
  const missingKey = getMissingEmbeddingKey();
  if (missingKey) {
    throw new AppError(503, `Set ${missingKey} in backend/.env to index documents.`, "embedding_unavailable");
  }

  const { documentId } = await saveDocumentUpload(
    userId,
    pdfFile.originalname,
    pdfFile.buffer,
    replacesDocumentId,
  ).catch((cause: unknown) => {
    throw toDocumentUploadError(cause);
  });

  response.status(202).json({
    status: "queued",
    documentId,
    filename: pdfFile.originalname,
    sizeBytes: pdfFile.size,
  });
}
