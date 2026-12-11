import { embedTexts, EmbeddingCreditsError, getConfiguredEmbedding } from "../embeddings/embedding.service.js";
import { getTransformersInputCheck, transformersEmbeddingModel } from "../embeddings/embedding.transformers.js";
import { chunkDocumentPages, type DocumentPage } from "./document.chunker.js";
import { DocumentIndexingError } from "./document.errors.js";
import { markDocumentFailed, saveIndexedDocument } from "./document.repository.js";

export async function indexDocument(documentId: string, userId: string, pages: readonly DocumentPage[]) {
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

    await saveIndexedDocument(documentId, userId, model, indexedChunks);
    return { chunkCount: chunks.length, embeddingModel: model };
  } catch (error) {
    try {
      await markDocumentFailed(documentId, userId);
    } catch {
      console.error("Unable to record the document indexing failure.");
    }
    if (error instanceof DocumentIndexingError) throw error;
    throw new DocumentIndexingError(documentId, "indexing_failed");
  }
}
