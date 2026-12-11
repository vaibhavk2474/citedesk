import { getConfiguredEmbedding, getMissingEmbeddingKey } from "../embeddings/embedding.service.js";
import { AppError } from "../errors/app.error.js";
import type { UserRequestHandler } from "../middleware/request-user.middleware.js";
import { toDocumentUploadError } from "./document.errors.js";
import { listOwnedDocuments } from "./document.repository.js";
import { saveDocumentUpload } from "./document.service.js";
import type { PdfUploadHandler } from "./document.validation.js";

export const listDocuments: UserRequestHandler = async (_request, response) => {
  const documents = await listOwnedDocuments(response.locals.userId).catch((cause: unknown) => {
    throw new AppError(500, "Documents could not be loaded.", "document_list_failed", { cause });
  });
  response.status(200).json({ documents });
};

export const uploadDocument: PdfUploadHandler = async (_request, response) => {
  const { userId, pdfFile } = response.locals;
  const missingKey = getMissingEmbeddingKey(getConfiguredEmbedding());
  if (missingKey) {
    throw new AppError(503, `Set ${missingKey} in backend/.env to index documents.`, "embedding_unavailable");
  }

  const { documentId, pages, chunkCount, embeddingModel } = await saveDocumentUpload(
    userId,
    pdfFile.originalname,
    pdfFile.buffer,
  ).catch((cause: unknown) => {
    throw toDocumentUploadError(cause);
  });

  response.status(201).json({
    status: "ready",
    documentId,
    filename: pdfFile.originalname,
    sizeBytes: pdfFile.size,
    pageCount: pages.length,
    chunkCount,
    embeddingModel,
    pages,
  });
};
