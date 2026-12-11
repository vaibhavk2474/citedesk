import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../db/database.pool.js";
import { withTransaction } from "../db/database.transaction.js";
import type { buildDocumentIndex } from "./document.indexer.js";
import { lockVisibleDocument, retireReplacedDocument, saveDocumentIndex, scheduleReplacementCleanup } from "./document.repository.js";

const maxAttempts = 3;
const leaseSeconds = 120;
export const indexingHeartbeatMs = 30_000;

type DocumentJob = {
  documentId: string;
  storageKey: string;
  userId: string;
  replacesDocumentId: string | null;
  attempts: number;
};
export type ClaimedDocumentJob = DocumentJob & { leaseId: string };

export async function enqueueDocumentIndex(client: PoolClient, documentId: string) {
  await client.query("INSERT INTO public.document_index_jobs (document_id) VALUES ($1)", [documentId]);
  await client.query(
    "UPDATE public.documents SET status = 'queued', index_error = NULL, updated_at = now() WHERE id = $1",
    [documentId],
  );
}

export async function claimDocumentIndex(): Promise<ClaimedDocumentJob | undefined> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<DocumentJob>(
      `SELECT d.id AS "documentId", d.storage_key AS "storageKey", d.user_id AS "userId",
         d.replaces_document_id AS "replacesDocumentId", j.attempts
       FROM public.document_index_jobs AS j JOIN public.documents AS d ON d.id = j.document_id
       WHERE d.status IN ('queued', 'processing')
         AND j.run_after <= clock_timestamp()
         AND (j.lease_until IS NULL OR j.lease_until <= clock_timestamp())
       ORDER BY j.run_after, d.id LIMIT 1 FOR UPDATE OF d, j SKIP LOCKED`,
    );
    const job = rows[0];
    if (!job) return undefined;
    if (job.attempts >= maxAttempts) {
      await failDocument(client, job.documentId, "Indexing was interrupted repeatedly. Upload the PDF again.");
      return undefined;
    }

    const leaseId = randomUUID();
    await client.query(
      `UPDATE public.document_index_jobs
       SET lease_id = $2, lease_until = clock_timestamp() + make_interval(secs => $3), attempts = attempts + 1
       WHERE document_id = $1`,
      [job.documentId, leaseId, leaseSeconds],
    );
    await client.query("UPDATE public.documents SET status = 'processing', updated_at = now() WHERE id = $1", [job.documentId]);
    return { ...job, attempts: job.attempts + 1, leaseId };
  });
}

export async function renewDocumentIndex(job: ClaimedDocumentJob): Promise<boolean> {
  const result = await pool.query(
    `UPDATE public.document_index_jobs
     SET lease_until = clock_timestamp() + make_interval(secs => $3)
     WHERE document_id = $1 AND lease_id = $2 AND lease_until > clock_timestamp()`,
    [job.documentId, job.leaseId, leaseSeconds],
  );
  return result.rowCount === 1;
}

async function lockCurrentLease(client: PoolClient, job: ClaimedDocumentJob): Promise<boolean> {
  const document = await client.query(
    "SELECT id FROM public.documents WHERE id = $1 AND status = 'processing' FOR UPDATE",
    [job.documentId],
  );
  if (document.rowCount !== 1) return false;
  const lease = await client.query(
    `SELECT document_id FROM public.document_index_jobs
     WHERE document_id = $1 AND lease_id = $2 AND lease_until > clock_timestamp() FOR UPDATE`,
    [job.documentId, job.leaseId],
  );
  return lease.rowCount === 1;
}

export async function completeDocumentIndex(
  job: ClaimedDocumentJob,
  pageCount: number,
  { embedding, chunks }: Awaited<ReturnType<typeof buildDocumentIndex>>,
) {
  return withTransaction(async (client) => {
    // Deletion and publishing both lock the original before locking a draft.
    const original = job.replacesDocumentId
      ? await lockVisibleDocument(client, job.replacesDocumentId, job.userId)
      : undefined;
    if (!await lockCurrentLease(client, job)) return;
    if (job.replacesDocumentId && original?.status !== "ready") {
      await scheduleReplacementCleanup(client, job.replacesDocumentId, job.userId);
      return;
    }

    await saveDocumentIndex(client, job.documentId, embedding, pageCount, chunks);
    if (job.replacesDocumentId) {
      await retireReplacedDocument(client, job.replacesDocumentId);
    }
    await client.query("DELETE FROM public.document_index_jobs WHERE document_id = $1", [job.documentId]);
  });
}

export async function recordDocumentIndexFailure(job: ClaimedDocumentJob, message: string, retry: boolean) {
  return withTransaction(async (client) => {
    if (!await lockCurrentLease(client, job)) return;
    if (!retry || job.attempts >= maxAttempts) {
      await failDocument(client, job.documentId, message);
      return;
    }
    await client.query(
      `UPDATE public.document_index_jobs
       SET lease_id = NULL, lease_until = NULL, run_after = clock_timestamp() + make_interval(secs => $2)
       WHERE document_id = $1`,
      [job.documentId, 5 * 2 ** (job.attempts - 1)],
    );
    await client.query("UPDATE public.documents SET status = 'queued', updated_at = now() WHERE id = $1", [job.documentId]);
  });
}

async function failDocument(client: PoolClient, documentId: string, message: string) {
  await client.query(
    "UPDATE public.documents SET status = 'failed', index_error = $2, updated_at = now() WHERE id = $1",
    [documentId, message],
  );
  await client.query("DELETE FROM public.document_index_jobs WHERE document_id = $1", [documentId]);
}
