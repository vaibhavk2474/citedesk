ALTER TABLE public.documents ADD COLUMN embedding_model text;

UPDATE public.documents
SET embedding_model = 'text-embedding-3-small'
WHERE status = 'ready';

ALTER TABLE public.documents
    ADD CONSTRAINT documents_embedding_model_valid
        CHECK (embedding_model IN ('text-embedding-3-small', 'gemini-embedding-2', 'Xenova/all-MiniLM-L6-v2')),
    ADD CONSTRAINT documents_ready_embedding_model_required
        CHECK (status <> 'ready' OR embedding_model IS NOT NULL);

ALTER TABLE public.document_chunks
    ALTER COLUMN embedding TYPE extensions.vector,
    ADD CONSTRAINT document_chunks_embedding_dimensions_valid
        CHECK (extensions.vector_dims(embedding) IN (384, 1536));
