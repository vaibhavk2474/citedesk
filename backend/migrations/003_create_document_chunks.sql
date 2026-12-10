CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.document_chunks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id uuid NOT NULL REFERENCES public.documents (id) ON DELETE CASCADE,
    page_number integer NOT NULL,
    chunk_index integer NOT NULL,
    content text NOT NULL,
    embedding extensions.vector(1536) NOT NULL,
    CONSTRAINT document_chunks_page_positive CHECK (page_number > 0),
    CONSTRAINT document_chunks_index_nonnegative CHECK (chunk_index >= 0),
    CONSTRAINT document_chunks_content_nonempty CHECK (btrim(content) <> ''),
    CONSTRAINT document_chunks_position_unique UNIQUE (document_id, page_number, chunk_index)
);

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
