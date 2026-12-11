import { embedTexts, getConfiguredEmbedding } from "../embeddings/embedding.service.js";
import { chunkDocumentPages, type DocumentPage } from "./document.chunker.js";

export async function buildDocumentIndex(pages: readonly DocumentPage[], signal: AbortSignal) {
  const embedding = getConfiguredEmbedding();
  const chunks = chunkDocumentPages(pages);
  if (chunks.length === 0) throw new Error("A document needs at least one text chunk to be indexed.");
  const vectors = await embedTexts(chunks.map((chunk) => chunk.content), embedding, "document", signal);
  return { embedding, chunks: chunks.map((chunk, index) => ({ ...chunk, embedding: vectors[index] })) };
}
