import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { getConfiguredEmbedding, getMissingEmbeddingKey } from "../embeddings/embedding.service.js";
import { DocumentIndexingError } from "./document.indexer.js";
import { PdfExtractionError, saveDocumentUpload } from "./document.service.js";
import { DocumentStorageError } from "./document.storage.js";

const pdfHeader = Buffer.from("%PDF-");
const indexingErrorStatus = {
  embedding_credits_exhausted: 503,
  embedding_failed: 502,
  indexing_failed: 500,
};

export const uploadDocument: RequestHandler = async (request, response) => {
  const file = request.file;
  if (!file || !file.originalname.trim()) {
    response.status(400).json({ error: "Attach one PDF in the file field." });
    return;
  }

  if (!file.buffer.subarray(0, pdfHeader.length).equals(pdfHeader)) {
    response.status(415).json({ error: "The uploaded file must be a PDF." });
    return;
  }

  const ownerId = env.devDocumentOwnerId;
  if (!ownerId) {
    response.status(503).json({
      code: "upload_unavailable",
      error: "Document upload requires a configured development owner.",
    });
    return;
  }

  const missingKey = getMissingEmbeddingKey(getConfiguredEmbedding());
  if (missingKey) {
    response.status(503).json({
      code: "embedding_unavailable",
      error: `Set ${missingKey} in backend/.env to index documents.`,
    });
    return;
  }

  try {
    const { documentId, pages, chunkCount, embeddingModel } = await saveDocumentUpload(ownerId, file.originalname, file.buffer);
    response.status(201).json({
      status: "ready",
      documentId,
      filename: file.originalname,
      sizeBytes: file.size,
      pageCount: pages.length,
      chunkCount,
      embeddingModel,
      pages,
    });
  } catch (error) {
    if (error instanceof PdfExtractionError) {
      response.status(422).json({ code: error.code, error: error.message });
      return;
    }

    if (error instanceof DocumentIndexingError) {
      const status = indexingErrorStatus[error.code];
      response.status(status).json({ code: error.code, error: error.message, documentId: error.documentId });
      return;
    }

    if (error instanceof DocumentStorageError) {
      const status = error.code === "storage_upload_failed" ? 502 : 503;
      response.status(status).json({ code: error.code, error: error.message });
      return;
    }

    console.error("Document upload failed unexpectedly.");
    response.status(500).json({ error: "The PDF could not be processed." });
  }
};
