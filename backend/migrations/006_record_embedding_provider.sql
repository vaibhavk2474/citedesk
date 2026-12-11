ALTER TABLE public.documents ADD COLUMN embedding_provider text;

UPDATE public.documents
SET embedding_provider = CASE embedding_model
    WHEN 'text-embedding-3-small' THEN 'openai'
    WHEN 'gemini-embedding-2' THEN 'gemini'
    WHEN 'Xenova/all-MiniLM-L6-v2' THEN 'transformers'
END
WHERE embedding_model IS NOT NULL;

ALTER TABLE public.documents DROP CONSTRAINT documents_embedding_model_valid;

ALTER TABLE public.documents
    ADD CONSTRAINT documents_embedding_provider_model_valid
        CHECK (
            (embedding_provider IS NULL AND embedding_model IS NULL)
            OR (embedding_provider IS NOT NULL AND embedding_model IS NOT NULL AND (
                (embedding_provider = 'openai' AND embedding_model = 'text-embedding-3-small')
                OR (embedding_provider = 'gemini' AND embedding_model = 'gemini-embedding-2')
                OR (embedding_provider = 'transformers' AND embedding_model = 'Xenova/all-MiniLM-L6-v2')
                OR (embedding_provider = 'grok' AND embedding_model ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]*$')
            ))
        );
