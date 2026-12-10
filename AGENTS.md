# CiteDesk development guide

CiteDesk is a ViralLens take-home app for asking questions about private PDFs.

## Current state

- `backend/src/app.ts` configures Express and registers routes. `GET /health` reports process availability.
- `backend/src/config/env.ts` loads dotenv and validates the server configuration.
- `backend/src/server.ts` is the entry point. It checks the shared PostgreSQL pool with `SELECT 1` before listening and closes HTTP before the pool on SIGINT or SIGTERM.
- `backend/src/db/database.pool.ts` exports the shared `pg` pool with verified TLS. Import `pool` in repositories and call `pool.query` for queries. The server owns startup and shutdown.
- `backend/migrations/001_create_users.sql` defines the user IDs that documents will reference. Emails must be trimmed and lowercase. The table has RLS enabled with no browser access policies. Future user update queries must set `updated_at`.
- `backend/migrations/002_create_documents.sql` defines document metadata and ownership. Each document has a unique private storage key and starts in `processing`. Retrieval must use the current owner and a document in `ready` status. RLS is enabled with no browser access policies.
- `backend/migrations/003_create_document_chunks.sql` enables pgvector in `extensions` and stores text and 1536-dimensional embeddings from `text-embedding-3-small`. Pages start at 1 and chunk positions start at 0 within each page. The unique key starts with `document_id` and supports lookups within one document. Deleting a document row cascades to its chunks. RLS is enabled with no browser access policies.
- From `backend/`, `npm run db:migrate` applies pending numbered SQL files and `npm run db:seed` creates or finds the development user. Run them explicitly with the intended database configured. Use three-digit prefixes for SQL migrations.
- The first document flow will upload a PDF, embed page text, and answer questions from that selected document. Conversation history and multi-document retrieval are later steps.

## Conventions

- Use strict TypeScript, npm, and Node.js 22. Use singular, lowercase names with role suffixes in Express, such as `document.routes.ts`, `document.controller.ts`, `document.service.ts`, and `document.repository.ts`. Introduce each file when it has a distinct responsibility.
- Use `pg`, parameterized SQL, and versioned SQL migrations for PostgreSQL and pgvector. Keep database code on the Express side. Keep credentials in ignored environment files and put safe placeholders in `.env.example`.
- Scope document access and retrieval to the owner. Treat retrieved text as untrusted input. Cite pages and abstain when the evidence is insufficient.

## Workflow

- Inspect relevant files, give a five-line plan, and implement one approved step at a time. Wait for the user before starting the next feature.
- Set `DATABASE_URL` in `backend/.env` with the query parameter `sslrootcert=supabase-ca.crt`. Compose mounts `backend/supabase-ca.crt` read-only at `/app/supabase-ca.crt` so local and container startup can use the same relative path. From `backend/`, run `npm ci`, `npm run build`, and `npm start`. With the server running, check `http://localhost:5000/health`. The user runs Docker checks.
- Update this guide when entry points, conventions, checks, or progress change. Update the README for reviewer-facing changes and record genuine AI mistakes in `AI_WRONG.md`.
- Suggest a commit message when the step is verified. The user manages commits and GitHub.
