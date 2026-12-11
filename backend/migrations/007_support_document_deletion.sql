ALTER TABLE public.documents DROP CONSTRAINT documents_status_valid;

ALTER TABLE public.documents ADD CONSTRAINT documents_status_valid
    CHECK (status IN ('processing', 'ready', 'failed', 'deleting'));
