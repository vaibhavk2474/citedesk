ALTER TABLE public.documents
    ADD COLUMN replaces_document_id uuid,
    ADD COLUMN is_hidden boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT documents_replacement_not_self CHECK (replaces_document_id <> id);

-- Keep the predecessor ID on a published replacement after cleanup removes the old row.
CREATE INDEX documents_replacement_target_idx ON public.documents (replaces_document_id)
    WHERE replaces_document_id IS NOT NULL;

CREATE UNIQUE INDEX documents_one_active_replacement_idx ON public.documents (replaces_document_id)
    WHERE replaces_document_id IS NOT NULL AND is_hidden AND status IN ('uploading', 'queued', 'processing');
