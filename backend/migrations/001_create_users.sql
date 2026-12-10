CREATE TABLE public.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_normalized CHECK (email <> '' AND email = lower(btrim(email))),
    CONSTRAINT users_password_hash_nonempty CHECK (btrim(password_hash) <> '')
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
