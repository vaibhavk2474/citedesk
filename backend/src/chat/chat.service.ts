import { findDocumentPassages, findOwnedDocument } from "../documents/document.repository.js";
import { embedTexts, UnsupportedEmbeddingError } from "../embeddings/embedding.service.js";
import type { EmbeddingSelection } from "../embeddings/embedding.types.js";
import { AppError } from "../errors/app.error.js";
import { answerGenerationError } from "../generation/generation.errors.js";
import { generateCitedAnswer } from "../generation/generation.service.js";

export type DocumentQuestion = {
  documentId: string;
  question: string;
};

const maxEvidenceDistance = 10;

function documentNotFound(): AppError {
  return new AppError(404, "Document not found.", "document_not_found");
}

function passageRetrievalError(cause: unknown): AppError {
  return new AppError(500, "The document passages could not be retrieved.", "passage_retrieval_failed", { cause });
}

async function embedQuestion(question: string, embedding: EmbeddingSelection): Promise<number[]> {
  const embeddingFailure = "The question could not be embedded using this document's model.";
  const [vector] = await embedTexts([question], embedding, "query").catch((cause: unknown) => {
    if (cause instanceof UnsupportedEmbeddingError) {
      throw new AppError(409, "Upload this PDF again to index it with the current embedding model.", "document_reindex_required", { cause });
    }
    throw new AppError(503, embeddingFailure, "query_embedding_failed", { cause });
  });

  if (vector.every((value) => value === 0)) {
    throw new AppError(503, embeddingFailure, "query_embedding_failed");
  }
  return vector;
}

export async function answerDocumentQuestion(userId: string, { documentId, question }: DocumentQuestion) {
  const document = await findOwnedDocument(documentId, userId).catch((cause: unknown) => {
    throw new AppError(500, "The document could not be checked.", "document_lookup_failed", { cause });
  });
  if (!document || document.status === "deleting") throw documentNotFound();
  if (document.status === "uploading" || document.status === "queued" || document.status === "processing") {
    throw new AppError(409, "The document is still being indexed.", "document_processing");
  }
  if (document.status !== "ready") {
    throw new AppError(409, "The document could not be indexed.", "document_failed");
  }

  const embedding = { model: document.embeddingModel, provider: document.embeddingProvider };
  const questionVector = await embedQuestion(question, embedding);
  const passages = await findDocumentPassages(
    document.id,
    userId,
    embedding,
    questionVector,
  ).catch((cause: unknown) => {
    throw passageRetrievalError(cause);
  });
  if (!passages) throw documentNotFound();

  const relevantPassages = passages.filter((passage) => passage.distance <= maxEvidenceDistance);
  const generation = relevantPassages.length > 0
    ? await generateCitedAnswer(question, relevantPassages).catch((cause: unknown) => {
      throw answerGenerationError(cause);
    })
    : null;
  const result = {
    documentId: document.id,
    embeddingModel: embedding.model,
    generationModel: generation?.generationModel ?? null,
  };

  if (!generation?.answer) {
    return {
      ...result,
      status: "insufficient_evidence",
      message: "I couldn't find enough evidence in the selected document to answer this question.",
      passages: [],
      citations: [],
    };
  }

  const currentDocument = await findOwnedDocument(document.id, userId).catch((cause: unknown) => {
    throw passageRetrievalError(cause);
  });
  if (currentDocument?.status !== "ready" || currentDocument.embeddingModel !== embedding.model
    || currentDocument.embeddingProvider !== embedding.provider) {
    throw documentNotFound();
  }

  return { ...result, ...generation.answer, status: "answered", passages: relevantPassages };
}
