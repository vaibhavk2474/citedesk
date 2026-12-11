import { PdfExtractionError } from "./document.errors.js";
import { buildDocumentIndex } from "./document.indexer.js";
import {
  type ClaimedDocumentJob, completeDocumentIndex, indexingHeartbeatMs, recordDocumentIndexFailure, renewDocumentIndex,
} from "./document.jobs.js";
import { extractPdfPages } from "./document.pdf.js";
import { downloadPdf } from "./document.storage.js";

export async function processDocumentIndex(job: ClaimedDocumentJob) {
  const leaseLost = new AbortController();
  let renewal: Promise<void> | undefined;
  const heartbeat = setInterval(() => {
    if (leaseLost.signal.aborted || renewal) return;
    renewal = renewDocumentIndex(job)
      .then((renewed) => { if (!renewed) leaseLost.abort(); })
      .catch(() => leaseLost.abort())
      .finally(() => { renewal = undefined; });
  }, indexingHeartbeatMs);

  try {
    if (!await renewDocumentIndex(job)) return;
    const bytes = await downloadPdf(job.storageKey);
    leaseLost.signal.throwIfAborted();
    const pages = await extractPdfPages(bytes, leaseLost.signal);
    if (leaseLost.signal.aborted || !await renewDocumentIndex(job)) return;
    const index = await buildDocumentIndex(pages, leaseLost.signal);
    if (!leaseLost.signal.aborted) await completeDocumentIndex(job, pages.length, index);
  } catch (error) {
    if (leaseLost.signal.aborted) return;
    const permanent = error instanceof PdfExtractionError;
    const message = permanent ? error.message : "The PDF could not be indexed. Upload it again to retry.";
    await recordDocumentIndexFailure(job, message, !permanent);
  } finally {
    clearInterval(heartbeat);
    await renewal;
  }
}
