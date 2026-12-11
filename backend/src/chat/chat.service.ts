import { findDocumentPassages, findOwnedDocument } from "../documents/document.repository.js";
import { embedTexts, EmbeddingCreditsError, type EmbeddingModel } from "../embeddings/embedding.service.js";
import { AppError } from "../errors/app.error.js";
import { generateCitedAnswer } from "../generation/generation.service.js";

export type DocumentQuestion = {
  documentId: string;
  question: string;
};

const maxEvidenceDistance = 0.9;

function documentNotFound(): AppError {
  return new AppError(404, "Document not found.", "document_not_found");
}

function passageRetrievalError(cause: unknown): AppError {
  return new AppError(500, "The document passages could not be retrieved.", "passage_retrieval_failed", { cause });
}

async function embedQuestion(question: string, model: EmbeddingModel): Promise<number[]> {
  const embeddingFailure = "The question could not be embedded using this document's model.";
  const [vector] = await embedTexts([question], { model, purpose: "query" }).catch((cause: unknown) => {
    if (cause instanceof EmbeddingCreditsError) {
      throw new AppError(503, "Add OpenAI API credits to embed questions for this document.", "embedding_credits_exhausted", { cause });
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
  if (!document) throw documentNotFound();
  if (document.status === "processing") {
    throw new AppError(409, "The document is still being indexed.", "document_processing");
  }
  if (document.status !== "ready") {
    throw new AppError(409, "The document could not be indexed.", "document_failed");
  }

  const questionVector = await embedQuestion(question, document.embeddingModel);
  const passages = await findDocumentPassages(
    document.id,
    userId,
    document.embeddingModel,
    questionVector,
  ).catch((cause: unknown) => {
    throw passageRetrievalError(cause);
  });
  if (!passages) throw documentNotFound();

  const relevantPassages = passages.filter((passage) => passage.distance <= maxEvidenceDistance);
  const result = { documentId: document.id, embeddingModel: document.embeddingModel };
  const citedAnswer = relevantPassages.length > 0
    ? await generateCitedAnswer(question, relevantPassages).catch((cause: unknown) => {
      throw new AppError(503, "The answer could not be generated.", "answer_generation_failed", { cause });
    })
    : null;

  if (!citedAnswer) {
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
  if (currentDocument?.status !== "ready" || currentDocument.embeddingModel !== document.embeddingModel) {
    throw documentNotFound();
  }

  return { ...result, ...citedAnswer, status: "answered", passages: relevantPassages };
}
