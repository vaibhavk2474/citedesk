CREATE TABLE public.documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
    original_filename text NOT NULL,
    storage_key text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'processing',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT documents_filename_nonempty CHECK (btrim(original_filename) <> ''),
    CONSTRAINT documents_storage_key_nonempty CHECK (btrim(storage_key) <> ''),
    CONSTRAINT documents_status_valid CHECK (status IN ('processing', 'ready', 'failed'))
);

CREATE INDEX documents_user_id_idx ON public.documents (user_id);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
