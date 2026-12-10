import type { RequestHandler } from "express";
import { findOwnedDocument } from "../documents/document.repository.js";
import { embedTexts, EmbeddingCreditsError } from "../embeddings/embedding.service.js";

const documentIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const maxQuestionLength = 2_000;

export function handleChatRequest(ownerId: string): RequestHandler {
  return async (request, response) => {
    const body = request.body as { documentId?: unknown; question?: unknown } | undefined;
    const documentId = typeof body?.documentId === "string" ? body.documentId.trim() : "";
    if (!documentIdPattern.test(documentId)) {
      response.status(400).json({
        code: "invalid_document_id",
        error: "Send a valid documentId UUID.",
      });
      return;
    }

    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (!question || question.length > maxQuestionLength) {
      response.status(400).json({
        code: "invalid_question",
        error: "Send a question between 1 and 2,000 characters.",
      });
      return;
    }

    try {
      const document = await findOwnedDocument(documentId, ownerId);
      if (!document) {
        response.status(404).json({
          code: "document_not_found",
          error: "Document not found.",
        });
        return;
      }

      if (document.status !== "ready") {
        response.status(409).json(document.status === "processing"
          ? { code: "document_processing", error: "The document is still being indexed." }
          : { code: "document_failed", error: "The document could not be indexed." });
        return;
      }

      try {
        await embedTexts([question], { model: document.embeddingModel, purpose: "query" });
      } catch (error) {
        response.status(503).json(error instanceof EmbeddingCreditsError
          ? { code: "embedding_credits_exhausted", error: "Add OpenAI API credits to embed questions for this document." }
          : { code: "query_embedding_failed", error: "The question could not be embedded using this document's model." });
        return;
      }

      response.status(200).json({
        status: "embedded",
        documentId: document.id,
        embeddingModel: document.embeddingModel,
      });
    } catch {
      response.status(500).json({
        code: "document_lookup_failed",
        error: "The document could not be checked.",
      });
    }
  };
}
