import { setTimeout as delay } from "node:timers/promises";
import { pool } from "./db/database.pool.js";
import { claimDocumentIndex } from "./documents/document.jobs.js";
import { finishDeferredDeletion, recoverInterruptedUpload } from "./documents/document.recovery.js";
import { processDocumentIndex } from "./documents/document.worker.js";
import { getMissingEmbeddingKey } from "./embeddings/embedding.service.js";

const shutdown = new AbortController();
const stop = () => shutdown.abort();
const pollMs = 2_000;
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

async function runWorker() {
  const missingKey = getMissingEmbeddingKey();
  if (missingKey) throw new Error(`Set ${missingKey} to start the document indexing worker.`);
  await pool.query("SELECT 1 FROM public.document_index_jobs LIMIT 1");
  console.log("CiteDesk document worker is running.");

  while (!shutdown.signal.aborted) {
    await recoverInterruptedUpload().catch(() => console.error("Could not check interrupted document uploads."));
    await finishDeferredDeletion().catch(() => console.error("Could not finish a deferred document deletion."));
    if (shutdown.signal.aborted) break;

    try {
      const job = await claimDocumentIndex();
      if (job) {
        await processDocumentIndex(job);
        continue;
      }
    } catch {
      console.error("Could not complete an indexing job. The worker will retry.");
    }

    await delay(pollMs, undefined, { signal: shutdown.signal }).catch((error: unknown) => {
      if (!shutdown.signal.aborted) throw error;
    });
  }
}

try {
  await runWorker();
} catch (error) {
  console.error(error instanceof Error && !("code" in error) ? error.message : "Document worker startup failed. Check PostgreSQL and run migrations.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
