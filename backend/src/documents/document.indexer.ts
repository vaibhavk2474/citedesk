import { embedTexts, EmbeddingCreditsError, getConfiguredEmbedding } from "../embeddings/embedding.service.js";
import { getTransformersInputCheck, transformersEmbeddingModel } from "../embeddings/embedding.transformers.js";
import { chunkDocumentPages, type DocumentPage } from "./document.chunker.js";
import { markDocumentFailed, saveIndexedDocument } from "./document.repository.js";

export class DocumentIndexingError extends Error {
  constructor(
    public readonly documentId: string,
    public readonly code: "embedding_credits_exhausted" | "embedding_failed" | "indexing_failed",
  ) {
    super(code === "embedding_credits_exhausted"
      ? "The PDF was saved, but OpenAI API credits are exhausted. Add API credits before indexing."
      : "The PDF was saved, but its text could not be indexed.");
  }
}

export async function indexDocument(documentId: string, ownerId: string, pages: readonly DocumentPage[]) {
  try {
    const { model } = getConfiguredEmbedding();
    const chunkOptions = model === transformersEmbeddingModel
      ? { chunkTokens: 200, overlapTokens: 35, fitsModel: await getTransformersInputCheck() }
      : undefined;
    const chunks = chunkDocumentPages(pages, chunkOptions);
    if (chunks.length === 0) {
      throw new Error("A document needs at least one text chunk to be indexed.");
    }

    const embeddings = await embedTexts(chunks.map((chunk) => chunk.content), { model }).catch((error: unknown) => {
      const code = error instanceof EmbeddingCreditsError ? "embedding_credits_exhausted" : "embedding_failed";
      throw new DocumentIndexingError(documentId, code);
    });
    const indexedChunks = chunks.map((chunk, index) => ({ ...chunk, embedding: embeddings[index] }));

    await saveIndexedDocument(documentId, ownerId, model, indexedChunks);
    return { chunkCount: chunks.length, embeddingModel: model };
  } catch (error) {
    try {
      await markDocumentFailed(documentId, ownerId);
    } catch {
      console.error("Unable to record the document indexing failure.");
    }
    if (error instanceof DocumentIndexingError) throw error;
    throw new DocumentIndexingError(documentId, "indexing_failed");
  }
}
