import { pool } from "../db/database.pool.js";
import type { EmbeddingSelection } from "../embeddings/embedding.types.js";
import type { DocumentChunk } from "./document.chunker.js";

type OwnedDocument = { id: string } & (
  | { status: "ready"; embeddingModel: string; embeddingProvider: string }
  | { status: "processing" | "failed"; embeddingModel: string | null; embeddingProvider: string | null }
);

export type DocumentPassage = DocumentChunk & { chunkId: string; distance: number };

type DocumentListEntry = {
  documentId: string;
  filename: string;
  status: OwnedDocument["status"];
  embeddingModel: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export async function listOwnedDocuments(userId: string): Promise<DocumentListEntry[]> {
  const { rows } = await pool.query<DocumentListEntry>(
    `SELECT id AS "documentId", original_filename AS filename, status,
       embedding_model AS "embeddingModel", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM public.documents
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [userId],
  );
  return rows;
}

export async function findOwnedDocument(
  documentId: string,
  userId: string,
): Promise<OwnedDocument | undefined> {
  const { rows } = await pool.query<OwnedDocument>(
    `SELECT id, status, embedding_model AS "embeddingModel", embedding_provider AS "embeddingProvider"
     FROM public.documents
     WHERE id = $1 AND user_id = $2`,
    [documentId, userId],
  );
  return rows[0];
}

export async function findDocumentPassages(
  documentId: string,
  userId: string,
  embedding: EmbeddingSelection,
  questionVector: readonly number[],
): Promise<DocumentPassage[] | undefined> {
  const { rows } = await pool.query<{ passages: DocumentPassage[] }>(
    `SELECT ARRAY(
       SELECT jsonb_build_object(
         'chunkId', chunk.id,
         'pageNumber', chunk.page_number,
         'chunkIndex', chunk.chunk_index,
         'content', chunk.content,
         'distance', chunk.embedding OPERATOR(extensions.<=>) $4::extensions.vector
       )
       FROM public.document_chunks AS chunk
       WHERE chunk.document_id = document.id
         AND extensions.vector_dims(chunk.embedding) = extensions.vector_dims($4::extensions.vector)
         AND extensions.vector_norm(chunk.embedding) > 0
       ORDER BY chunk.embedding OPERATOR(extensions.<=>) $4::extensions.vector,
         chunk.page_number, chunk.chunk_index
       LIMIT 5
     ) AS passages
     FROM public.documents AS document
     WHERE document.id = $1 AND document.user_id = $2
       AND document.status = 'ready' AND document.embedding_model = $3 AND document.embedding_provider = $5`,
    [documentId, userId, embedding.model, JSON.stringify(questionVector), embedding.provider],
  );
  return rows[0]?.passages;
}

export async function createProcessingDocument(document: {
  id: string;
  userId: string;
  filename: string;
  storageKey: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO public.documents (id, user_id, original_filename, storage_key, status)
     VALUES ($1, $2, $3, $4, 'processing')`,
    [document.id, document.userId, document.filename, document.storageKey],
  );
}

export async function markDocumentFailed(documentId: string, userId: string): Promise<void> {
  await pool.query(
    `UPDATE public.documents
     SET status = 'failed', updated_at = now()
     WHERE id = $1 AND user_id = $2 AND status = 'processing'`,
    [documentId, userId],
  );
}

export async function saveIndexedDocument(
  documentId: string,
  userId: string,
  embedding: EmbeddingSelection,
  chunks: readonly (DocumentChunk & { embedding: number[] })[],
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query(
      `SELECT id FROM public.documents
       WHERE id = $1 AND user_id = $2 AND status = 'processing'
       FOR UPDATE`,
      [documentId, userId],
    );
    if (rowCount !== 1) {
      throw new Error("No processing document matches this owner.");
    }

    const insertBatchSize = 64;
    for (let start = 0; start < chunks.length; start += insertBatchSize) {
      const batch = chunks.slice(start, start + insertBatchSize);
      await client.query(
        `INSERT INTO public.document_chunks (document_id, page_number, chunk_index, content, embedding)
         SELECT $1::uuid, chunk.page_number, chunk.chunk_index, chunk.content, chunk.embedding::extensions.vector
         FROM unnest($2::integer[], $3::integer[], $4::text[], $5::text[])
           AS chunk(page_number, chunk_index, content, embedding)`,
        [
          documentId,
          batch.map((chunk) => chunk.pageNumber),
          batch.map((chunk) => chunk.chunkIndex),
          batch.map((chunk) => chunk.content),
          batch.map((chunk) => JSON.stringify(chunk.embedding)),
        ],
      );
    }

    await client.query(
      `UPDATE public.documents
       SET status = 'ready', embedding_model = $3, embedding_provider = $4, updated_at = now()
       WHERE id = $1 AND user_id = $2 AND status = 'processing'`,
      [documentId, userId, embedding.model, embedding.provider],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
