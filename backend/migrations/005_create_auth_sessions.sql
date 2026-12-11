ALTER TABLE public.users ADD COLUMN display_name text;
ALTER TABLE public.users ADD CONSTRAINT users_display_name_valid
    CHECK (display_name IS NULL OR (display_name = btrim(display_name) AND char_length(display_name) BETWEEN 1 AND 80));

CREATE TABLE public.auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
    revoked_at timestamptz
);

CREATE INDEX auth_sessions_user_id_idx ON public.auth_sessions (user_id);
CREATE INDEX auth_sessions_expires_at_idx ON public.auth_sessions (expires_at);

CREATE TABLE public.auth_session_tokens (
    refresh_hash text PRIMARY KEY,
    access_hash text NOT NULL UNIQUE,
    session_id uuid NOT NULL REFERENCES public.auth_sessions (id) ON DELETE CASCADE,
    access_expires_at timestamptz NOT NULL,
    rotated_at timestamptz
);

CREATE INDEX auth_session_tokens_session_id_idx ON public.auth_session_tokens (session_id);

ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_session_tokens ENABLE ROW LEVEL SECURITY;
