import { embedTexts, getConfiguredEmbedding } from "../embeddings/embedding.service.js";
import { chunkDocumentPages, type DocumentPage } from "./document.chunker.js";
import { DocumentIndexingError } from "./document.errors.js";
import { markDocumentFailed, saveIndexedDocument } from "./document.repository.js";

export async function indexDocument(documentId: string, userId: string, pages: readonly DocumentPage[]) {
  try {
    const embedding = getConfiguredEmbedding();
    const chunks = chunkDocumentPages(pages);
    if (chunks.length === 0) {
      throw new Error("A document needs at least one text chunk to be indexed.");
    }

    const vectors = await embedTexts(chunks.map((chunk) => chunk.content), embedding).catch((cause: unknown) => {
      throw new DocumentIndexingError(documentId, "embedding_failed", { cause });
    });
    const indexedChunks = chunks.map((chunk, index) => ({ ...chunk, embedding: vectors[index] }));

    await saveIndexedDocument(documentId, userId, embedding, indexedChunks);
    return { chunkCount: chunks.length, embeddingModel: embedding.model };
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
