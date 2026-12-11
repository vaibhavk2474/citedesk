import type { PoolClient } from "pg";
import { pool } from "../db/database.pool.js";
import { withTransaction } from "../db/database.transaction.js";
import type { EmbeddingSelection } from "../embeddings/embedding.types.js";
import type { DocumentChunk } from "./document.chunker.js";

type OwnedDocument = { id: string } & (
  | { status: "ready"; embeddingModel: string; embeddingProvider: string }
  | { status: "uploading" | "queued" | "processing" | "failed" | "deleting"; embeddingModel: string | null; embeddingProvider: string | null }
);

export type DocumentPassage = DocumentChunk & { chunkId: string; distance: number };

type DocumentListEntry = {
  documentId: string;
  filename: string;
  status: OwnedDocument["status"];
  embeddingModel: string | null;
  sizeBytes: number | null;
  pageCount: number | null;
  chunkCount: number | null;
  indexError: string | null;
  deletionScheduled: boolean;
  replacesDocumentId: string | null;
  replacement: {
    documentId: string;
    filename: string;
    status: "uploading" | "queued" | "processing" | "failed";
    error: string | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
};

export async function listOwnedDocuments(userId: string): Promise<DocumentListEntry[]> {
  const { rows } = await pool.query<DocumentListEntry>(
    `SELECT d.id AS "documentId", d.original_filename AS filename, d.status,
       d.embedding_model AS "embeddingModel", d.size_bytes AS "sizeBytes",
       d.page_count AS "pageCount", d.chunk_count AS "chunkCount", d.index_error AS "indexError",
       d.delete_after IS NOT NULL AS "deletionScheduled", d.created_at AS "createdAt", d.updated_at AS "updatedAt",
       d.replaces_document_id AS "replacesDocumentId", replacement.details AS replacement
     FROM public.documents AS d
     LEFT JOIN LATERAL (
       SELECT jsonb_build_object('documentId', candidate.id, 'filename', candidate.original_filename,
         'status', candidate.status, 'error', candidate.index_error) AS details
       FROM public.documents AS candidate
       WHERE candidate.replaces_document_id = d.id AND candidate.user_id = d.user_id
         AND candidate.is_hidden AND candidate.status IN ('uploading', 'queued', 'processing', 'failed')
       ORDER BY candidate.created_at DESC, candidate.id DESC LIMIT 1
     ) AS replacement ON true
     WHERE d.user_id = $1 AND NOT d.is_hidden
     ORDER BY d.created_at DESC, d.id DESC`,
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
     WHERE id = $1 AND user_id = $2 AND NOT is_hidden`,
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
       AND document.status = 'ready' AND NOT document.is_hidden
       AND document.embedding_model = $3 AND document.embedding_provider = $5`,
    [documentId, userId, embedding.model, JSON.stringify(questionVector), embedding.provider],
  );
  return rows[0]?.passages;
}

export type DocumentUpload = {
  id: string;
  userId: string;
  filename: string;
  storageKey: string;
  sizeBytes: number;
  replacesDocumentId?: string;
};

export async function createUploadingDocument(document: DocumentUpload, db: PoolClient | typeof pool = pool): Promise<void> {
  const replaces = document.replacesDocumentId ?? null;
  await db.query(
    `INSERT INTO public.documents (id, user_id, original_filename, storage_key, size_bytes, status,
       replaces_document_id, is_hidden)
     VALUES ($1, $2, $3, $4, $5, 'uploading', $6, $6::uuid IS NOT NULL)`,
    [document.id, document.userId, document.filename, document.storageKey, document.sizeBytes, replaces],
  );
}

export async function lockVisibleDocument(client: PoolClient, documentId: string, userId: string) {
  const { rows } = await client.query<{ status: OwnedDocument["status"] }>(
    "SELECT status FROM public.documents WHERE id = $1 AND user_id = $2 AND NOT is_hidden FOR UPDATE",
    [documentId, userId],
  );
  return rows[0];
}

export async function scheduleReplacementCleanup(client: PoolClient, documentId: string, userId: string) {
  await client.query(
    `WITH cancelled AS (
       UPDATE public.documents
       SET status = 'deleting', updated_at = now(),
         delete_after = clock_timestamp() + CASE WHEN status = 'uploading' THEN interval '60 seconds' ELSE interval '0' END
       WHERE replaces_document_id = $1 AND user_id = $2 AND is_hidden
         AND status IN ('uploading', 'queued', 'processing', 'failed')
       RETURNING id
     )
     DELETE FROM public.document_index_jobs WHERE document_id IN (SELECT id FROM cancelled)`,
    [documentId, userId],
  );
}

export async function retireReplacedDocument(client: PoolClient, documentId: string) {
  await client.query(
    `UPDATE public.documents
     SET is_hidden = true, status = 'deleting', delete_after = clock_timestamp(), updated_at = now()
     WHERE id = $1`,
    [documentId],
  );
}

export async function beginDocumentDeletion(documentId: string, userId: string) {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ status: OwnedDocument["status"]; storageKey: string; deferred: boolean }>(
      `SELECT status, storage_key AS "storageKey",
         COALESCE(delete_after > clock_timestamp(), false) AS deferred
       FROM public.documents
       WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [documentId, userId],
    );
    const document = rows[0];
    if (!document || document.status === "deleting") return document;

    await client.query(
      `UPDATE public.documents
       SET status = 'deleting', updated_at = now(),
           delete_after = CASE WHEN status = 'uploading' THEN clock_timestamp() + interval '60 seconds' END
       WHERE id = $1 AND user_id = $2`,
      [documentId, userId],
    );
    await client.query("DELETE FROM public.document_index_jobs WHERE document_id = $1", [documentId]);
    await scheduleReplacementCleanup(client, documentId, userId);
    return { ...document, deferred: document.status === "uploading" };
  });
}

export async function finishDocumentDeletion(documentId: string, userId: string): Promise<void> {
  await pool.query(
    "DELETE FROM public.documents WHERE id = $1 AND user_id = $2 AND status = 'deleting'",
    [documentId, userId],
  );
}

export async function saveDocumentIndex(
  client: PoolClient,
  documentId: string,
  embedding: EmbeddingSelection,
  pageCount: number,
  chunks: readonly (DocumentChunk & { embedding: number[] })[],
): Promise<void> {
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
     SET status = 'ready', is_hidden = false, embedding_model = $2, embedding_provider = $3,
         page_count = $4, chunk_count = $5, index_error = NULL, updated_at = now()
     WHERE id = $1 AND status = 'processing'`,
    [documentId, embedding.model, embedding.provider, pageCount, chunks.length],
  );
}
