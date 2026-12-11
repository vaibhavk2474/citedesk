ALTER TABLE public.documents DROP CONSTRAINT documents_status_valid;

ALTER TABLE public.documents
    ADD COLUMN size_bytes integer CHECK (size_bytes > 0),
    ADD COLUMN page_count integer CHECK (page_count > 0),
    ADD COLUMN chunk_count integer CHECK (chunk_count > 0),
    ADD COLUMN index_error text,
    ADD COLUMN delete_after timestamptz,
    ADD CONSTRAINT documents_status_valid
        CHECK (status IN ('uploading', 'queued', 'processing', 'ready', 'failed', 'deleting'));

-- Rows left by the synchronous uploader cannot be claimed by the new worker.
UPDATE public.documents
SET status = 'failed', index_error = 'Indexing was interrupted. Upload the PDF again to rebuild its index.', updated_at = now()
WHERE status = 'processing';

CREATE TABLE public.document_index_jobs (
    document_id uuid PRIMARY KEY REFERENCES public.documents (id) ON DELETE CASCADE,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    run_after timestamptz NOT NULL DEFAULT now(),
    lease_id uuid,
    lease_until timestamptz,
    CHECK ((lease_id IS NULL) = (lease_until IS NULL))
);

CREATE INDEX document_index_jobs_runnable_idx ON public.document_index_jobs (run_after);
CREATE INDEX documents_upload_recovery_idx ON public.documents (updated_at) WHERE status = 'uploading';
CREATE INDEX documents_deferred_deletion_idx ON public.documents (delete_after) WHERE status = 'deleting';

ALTER TABLE public.document_index_jobs ENABLE ROW LEVEL SECURITY;
