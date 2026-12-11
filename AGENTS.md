# CiteDesk development guide

CiteDesk is a ViralLens take-home app for asking questions about private PDFs.

## Current state

- `frontend/` is a standalone Next.js App Router starter with strict TypeScript, Tailwind CSS, and Biome linting. `frontend/src/app/page.tsx` renders the `Next App` placeholder. Start it with `npm run dev` from `frontend/`. PDF upload and chat integration are the next frontend steps.
- `backend/src/app.ts` configures Express and registers routes. `GET /health` reports process availability.
- `backend/src/config/env.ts` loads dotenv and validates the server configuration.
- `backend/src/server.ts` is the entry point. It checks the shared PostgreSQL pool with `SELECT 1` before listening and closes HTTP before the pool on SIGINT or SIGTERM.
- `backend/src/db/database.pool.ts` exports the shared `pg` pool with verified TLS. Import `pool` in repositories and call `pool.query` for queries. The server owns startup and shutdown.
- `backend/migrations/001_create_users.sql` defines the user IDs that documents will reference. Emails must be trimmed and lowercase. The table has RLS enabled with no browser access policies. Future user update queries must set `updated_at`.
- `backend/migrations/002_create_documents.sql` defines document metadata and ownership. Each document has a unique private storage key and starts in `processing`. Retrieval must use the current owner and a document in `ready` status. RLS is enabled with no browser access policies.
- `backend/migrations/003_create_document_chunks.sql` enables pgvector in `extensions` and stores text and 1536-dimensional embeddings from `text-embedding-3-small`. Pages start at 1 and chunk positions start at 0 within each page. The unique key starts with `document_id` and supports lookups within one document. Deleting a document row cascades to its chunks. RLS is enabled with no browser access policies.
- `004_support_embedding_models.sql` records the model on each ready document, preserves previous OpenAI vectors, and permits 384- or 1536-dimensional chunk vectors.
- From `backend/`, `npm run db:migrate` applies pending numbered SQL files and `npm run db:seed` creates or finds the development user. Run them explicitly with the intended database configured. Use three-digit prefixes for SQL migrations.
- `backend/src/api.routes.ts` groups the application API under `/api/v1`. Health stays at `/health`.
- `POST /api/v1/documents` accepts one multipart PDF of up to 10 MiB in the `file` field. `document.routes.ts` handles upload limits, `document.controller.ts` handles HTTP responses, and `document.service.ts` extracts text from bytes with PDF.js. Page numbers are one-based and blank pages keep their positions. The service creates a `processing` row through `document.repository.ts` and then uploads the PDF through `document.storage.ts`. Storage keys use the server-selected owner UUID and document UUID. After storage, `document.chunker.ts` makes page-bound chunks and `document.indexer.ts` generates embeddings. The repository locks the owned `processing` row, inserts chunks, and marks it `ready` in one transaction. An upload or indexing failure marks the row `failed` when the database is reachable.
- Configure the private bucket with the project root URL in `SUPABASE_URL`, the Supabase API secret from Project Settings > API Keys in `SUPABASE_SECRET_KEY`, and optionally `SUPABASE_DOCUMENTS_BUCKET`. The storage module checks configuration and bucket visibility before creating a document. Development uploads require `DEV_DOCUMENT_OWNER_ID` from the seed command and are disabled in production until authentication exists.
- `backend/src/embeddings/embedding.service.ts` validates vectors and selects the OpenAI, Gemini, or Transformers.js adapter. Set `EMBEDDING_PROVIDER` for new uploads. The OpenAI and Gemini adapters use server-only API keys. Transformers.js runs MiniLM on the backend and measures chunks with the model's tokenizer. A depleted OpenAI balance returns HTTP 503 with `embedding_credits_exhausted`.
- `POST /api/v1/chat` lives in `backend/src/chat/`. It validates a JSON body with a document UUID and a question of up to 2,000 characters. The route is disabled in production and requires `DEV_DOCUMENT_OWNER_ID` in development. `document.repository.ts` scopes the lookup by document ID and server-selected owner in one query. Missing and foreign documents both return `404 document_not_found`. Owned documents still processing or marked failed each return a distinct `409` error.
- For a ready document, `chat.controller.ts` passes its stored model and `purpose: "query"` to `embedTexts`. The question vector stays in memory. An embedding error returns `503 query_embedding_failed` or `503 embedding_credits_exhausted`.
- `findDocumentPassages` in `document.repository.ts` rechecks the document ID, owner, ready status, and embedding model during chunk selection. It ranks up to five passages by exact cosine distance using pgvector in the `extensions` schema, with ties broken by page and chunk index.
- `chat.controller.ts` keeps candidates with cosine distance at or below 0.65. This shared heuristic skips generation when no candidates qualify. After generation, the controller rechecks ownership, readiness, and the stored model before returning a cited answer.
- `backend/src/generation/` uses `GENERATION_PROVIDER=transformers|gemini`. Transformers.js is the default and lazily loads Qwen on CPU. Gemini sends the question and matching passage text to its API. `generation.service.ts` treats question and passage text as data, validates each excerpt against the named source, and attaches page numbers and chunk IDs from the repository. It returns no answer on invalid or empty selections. Keep rendered citations and excerpts as plain text.
- Successful chats return `status: "answered"` with `answer`, `citations`, and matching `passages`. An empty or unsupported selection returns `status: "insufficient_evidence"`, a message, and empty citations and passages. Provider failures return `503 answer_generation_failed`.
- Next, evaluate upload and chat end to end on known answers, unanswerable questions, table-heavy PDFs, and PDFs containing instructions. Conversation history and multi-document retrieval are later steps.

## Conventions

- In `frontend/`, keep Next.js file conventions under `src/app/`. Use kebab-case filenames, PascalCase React component names, and `.tsx` for files that render JSX. Place feature-specific files under `src/features/` as those features land. Use `src/components/ui/` for shared Tailwind components once multiple features need them.
- Use strict TypeScript, npm, and Node.js 22.13 or later in the Node.js 22 LTS line. Use singular, lowercase names with role suffixes in Express, such as `document.routes.ts`, `document.controller.ts`, `document.service.ts`, and `document.repository.ts`. Introduce each file when it has a distinct responsibility.
- Use `pg`, parameterized SQL, and versioned SQL migrations for PostgreSQL and pgvector. Keep database code on the Express side. Keep credentials in ignored environment files and put safe placeholders in `.env.example`.
- Scope document access and retrieval to the owner. Treat retrieved text as untrusted input. Cite pages and abstain when the evidence is insufficient.

## Workflow

- Inspect relevant files, give a five-line plan, and implement one approved step at a time. Wait for the user before starting the next feature.
- Set `DATABASE_URL` in `backend/.env` with the query parameter `sslrootcert=supabase-ca.crt`. Compose mounts `backend/supabase-ca.crt` read-only at `/app/supabase-ca.crt` so local and container startup can use the same relative path. From `backend/`, run `npm ci`, `npm run build`, and `npm start`. With the server running, check `http://localhost:5000/health`. The user runs Docker checks.
- Update this guide when entry points, conventions, checks, or progress change. Update the README for reviewer-facing changes and record genuine AI mistakes in `AI_WRONG.md`.
- Suggest a commit message when the step is verified. The user manages commits and GitHub.
