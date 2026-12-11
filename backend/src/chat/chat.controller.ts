import type { RequestHandler } from "express";
import { findDocumentPassages, findOwnedDocument } from "../documents/document.repository.js";
import { embedTexts, EmbeddingCreditsError } from "../embeddings/embedding.service.js";
import { generateCitedAnswer } from "../generation/generation.service.js";

const documentIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const maxQuestionLength = 2_000;
const maxEvidenceDistance = 0.9 //0.65; // need to change for tranformers
const documentNotFound = { code: "document_not_found", error: "Document not found." };

export function handleChatRequest(ownerId: string): RequestHandler {
  return async (request, response) => {
    debugger;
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
        response.status(404).json(documentNotFound);
        return;
      }

      if (document.status !== "ready") {
        response.status(409).json(document.status === "processing"
          ? { code: "document_processing", error: "The document is still being indexed." }
          : { code: "document_failed", error: "The document could not be indexed." });
        return;
      }

      let questionVector: number[];
      try {
        [questionVector] = await embedTexts([question], { model: document.embeddingModel, purpose: "query" });
        if (questionVector.every((value) => value === 0)) {
          throw new Error("Cosine distance requires a nonzero question vector.");
        }
      } catch (error) {
        response.status(503).json(error instanceof EmbeddingCreditsError
          ? { code: "embedding_credits_exhausted", error: "Add OpenAI API credits to embed questions for this document." }
          : { code: "query_embedding_failed", error: "The question could not be embedded using this document's model." });
        return;
      }

      try {
        const passages = await findDocumentPassages(document.id, ownerId, document.embeddingModel, questionVector);
        if (!passages) {
          response.status(404).json(documentNotFound);
          return;
        }

        const relevantPassages = passages.filter((passage) => passage.distance <= maxEvidenceDistance);// use 0.9 for transform
        const result = {
          documentId: document.id,
          embeddingModel: document.embeddingModel,
        };
        let citedAnswer = null;
        if (relevantPassages.length > 0) {
          try {
            citedAnswer = await generateCitedAnswer(question, relevantPassages);
          } catch {
            response.status(503).json({
              code: "answer_generation_failed",
              error: "The answer could not be generated.",
            });
            return;
          }
        }
        if (!citedAnswer) {
          response.status(200).json({
            ...result,
            status: "insufficient_evidence",
            message: "I couldn't find enough evidence in the selected document to answer this question.",
            passages: [],
            citations: [],
          });
          return;
        }

        const currentDocument = await findOwnedDocument(document.id, ownerId);
        if (currentDocument?.status !== "ready" || currentDocument.embeddingModel !== document.embeddingModel) {
          response.status(404).json(documentNotFound);
          return;
        }
        response.status(200).json({
          ...result,
          ...citedAnswer,
          status: "answered",
          passages: relevantPassages,
        });
      } catch {
        response.status(500).json({
          code: "passage_retrieval_failed",
          error: "The document passages could not be retrieved.",
        });
      }
    } catch {
      response.status(500).json({
        code: "document_lookup_failed",
        error: "The document could not be checked.",
      });
    }
  };
}
