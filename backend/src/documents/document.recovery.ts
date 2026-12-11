import { AppError } from "../errors/app.error.js";
import { pool } from "../db/database.pool.js";
import { withTransaction } from "../db/database.transaction.js";
import { deleteOwnedDocument } from "./document.deletion.js";
import { enqueueDocumentIndex } from "./document.jobs.js";
import { storedPdfExists } from "./document.storage.js";

export async function recoverInterruptedUpload() {
  await withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; storageKey: string }>(
      `SELECT id, storage_key AS "storageKey" FROM public.documents
       WHERE status = 'uploading' AND updated_at <= now() - interval '90 seconds'
       ORDER BY updated_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    const document = rows[0];
    if (!document) return;

    if (await storedPdfExists(document.storageKey)) {
      await enqueueDocumentIndex(client, document.id);
    } else {
      await client.query(
        `UPDATE public.documents
         SET status = 'failed', index_error = 'The upload did not finish. Upload the PDF again.', updated_at = now()
         WHERE id = $1`,
        [document.id],
      );
    }
  });
}

export async function finishDeferredDeletion() {
  const { rows } = await pool.query<{ id: string; userId: string }>(
    `SELECT id, user_id AS "userId" FROM public.documents
     WHERE status = 'deleting' AND delete_after <= clock_timestamp()
     ORDER BY delete_after, id LIMIT 1`,
  );
  const document = rows[0];
  if (!document) return;

  try {
    await deleteOwnedDocument(document.userId, document.id);
  } catch (error) {
    if (error instanceof AppError && error.code === "document_not_found") return;
    // Visible deletions can be retried from the UI. Hidden copies need automatic retries.
    await pool.query(
      `UPDATE public.documents SET
         delete_after = CASE WHEN is_hidden THEN clock_timestamp() + interval '60 seconds' ELSE NULL END,
         updated_at = now()
       WHERE id = $1 AND status = 'deleting'`,
      [document.id],
    );
    throw error;
  }
}
