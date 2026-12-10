# CiteDesk

CiteDesk is a ViralLens take-home project for chatting with private documents. The initial milestone provides an Express service written in strict TypeScript and a health endpoint.

## Run with Docker

Complete the PostgreSQL setup below, then start Compose from the repository root.

```sh
docker compose up --build
```

Open [http://localhost:5000/health](http://localhost:5000/health) or run `curl -i http://localhost:5000/health`. The service returns HTTP 200 with this JSON:

```json
{"status":"ok","service":"citedesk-backend"}
```

Compose publishes the port on the local machine and mounts the source directory for hot reload. Dependencies stay inside the image. Rebuild the image after changing dependencies or TypeScript configuration.

## Run without Docker

Use Node.js 22 LTS (22.13 or later) and npm. Set `DATABASE_URL` in `backend/.env`, then run the following from the repository root:

```sh
cd backend
npm ci
npm run dev
```

For a compiled build, run `npm run build` followed by `npm start` from `backend/`. The service defaults to port 5000. To change it locally, edit `PORT` in `backend/.env`.

## Backend structure

- `backend/src/app.ts` configures Express and registers routes.
- `backend/src/server.ts` starts the server and handles shutdown. On SIGINT or SIGTERM, it stops accepting requests, lets active requests finish, then closes the PostgreSQL pool. Shutdown has a 10-second deadline.
- `backend/src/config/env.ts` loads and validates environment variables.
- `backend/src/db/database.pool.ts` exports one PostgreSQL pool per server process. Database code imports the same `pool` for queries.

## Upload a PDF in development

Create a private Supabase Storage bucket called `documents`. In `backend/.env`, set `SUPABASE_URL` to the project root URL (`https://<project-ref>.supabase.co`) and paste the full `sb_secret_` API key from Supabase Project Settings > API Keys into `SUPABASE_SECRET_KEY`. The S3 endpoint and credentials use a separate API. If the bucket has a different name, set `SUPABASE_DOCUMENTS_BUCKET`. Set `DEV_DOCUMENT_OWNER_ID` to the UUID printed by `npm run db:seed`. Keep the secret key on the server.

Apply the database migrations, then select an embedding provider using the settings below. Start the backend and send one PDF of up to 10 MiB as the multipart `file` field.

```sh
curl -i -F "file=@sample.pdf" http://localhost:5000/api/v1/documents
```

A successful upload returns HTTP 201 with a `ready` status, document ID, filename, file size, chunk count, embedding model, and extracted text by page. Supabase Storage holds the original PDF and `public.documents` holds the owner and storage key. Page numbers start at 1, and blank pages keep their positions. A missing file returns 400, a non-PDF returns 415, and an oversized file returns 413. A corrupt or password-protected PDF or one with no selectable text returns 422 with a specific error code.

Image-only pages require OCR. The API reports invalid Storage settings, rejected credentials, missing buckets, and public buckets before creating a document. A failed storage upload marks the document `failed`. The upload route is disabled when `NODE_ENV=production` until authentication is implemented. Indexing runs in the upload request. If it fails after the PDF is stored, the API returns the document ID and keeps the original private. PostgreSQL rolls back any partial chunk writes.

## Text embeddings

Set `EMBEDDING_PROVIDER` in `backend/.env` and restart Express or recreate the Docker container. When the variable is unset, the backend uses OpenAI.

| Provider | Model and vector size | Setup | Trade-off |
| --- | --- | --- | --- |
| `openai` | `text-embedding-3-small`, 1,536 values | `OPENAI_API_KEY` | Batches run on hosted infrastructure and the model supports longer inputs. Requires API credits and sends extracted text to OpenAI. |
| `gemini` | `gemini-embedding-2`, 1,536 values | `GEMINI_API_KEY` | Hosted free-tier option for sample PDFs. Google lists free-tier inputs as usable to improve its products, which matters for private reviewer documents. |
| `transformers` | `Xenova/all-MiniLM-L6-v2`, 384 values | Optional `TRANSFORMERS_CACHE_DIR` | Runs in the Express process on CPU and keeps embedding inputs there. The pinned model downloads on first use and can be cached. |

[OpenAI embedding model](https://developers.openai.com/api/docs/models/text-embedding-3-small) · [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data) · [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing/#gemini-embedding-2) · [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

The vector size is the number of values the model uses to represent one passage. More dimensions increase storage and can increase comparison cost. Retrieval quality depends on how well the model finds the relevant passage. Use the same model for the document and the question, even when two models produce the same vector size.

### PDF and retrieval decisions

PDF.js extracts selectable text before any provider is called. Every chunk stays on one PDF page so an answer can cite the original page. The hosted models use windows of up to 600 source tokens with about 80 tokens of overlap. MiniLM uses smaller windows and checks them with its own tokenizer, since the model truncates inputs beyond 256 tokens by default. These choices keep headings and nearby text together while limiting input size.

Changing the embedding model affects how passages rank. Scans need OCR, and table accuracy depends on retaining the relationship between rows and columns during extraction. Evaluate provider choices on a policy PDF and a table-heavy PDF by checking whether the expected passage is retrieved and the page number can be verified. For a zero-cost demo with private PDFs, start with Transformers.js. OpenAI is an option when API credits are available and hosted inference or longer input windows matter.

### Switching providers

Apply migration `004` before uploading with this version. The chosen provider applies to new uploads. CiteDesk records the model on each ready document and preserves older OpenAI embeddings. Future chat retrieval should embed a question with the document's recorded model. Existing files that need to switch models require re-indexing, which the upload endpoint does not do automatically. When serving existing documents indexed with a hosted provider, keep that provider's credential available.

If OpenAI returns `embedding_credits_exhausted`, switch to the local provider or check the credit balance for the API organization that issued the key.

## PostgreSQL connection

Set `DATABASE_URL` in `backend/.env` to the Supabase Session pooler URI. The backend uses `pg` with verified TLS. Startup requires the URL and runs `SELECT 1` on the shared pool before opening the HTTP port.

Download the CA certificate from your Supabase project's Database Settings and save it as `backend/supabase-ca.crt`. Add `sslrootcert=supabase-ca.crt` to the query string of `DATABASE_URL`. Both local npm and Compose use that relative path. Compose mounts the certificate read-only at `/app/supabase-ca.crt` and loads `backend/.env`. Keep `backend/.env` out of Git.

## Database migrations

With `backend/.env` configured and dependencies installed, run `npm run db:migrate` from `backend/`. It applies pending numbered SQL files from `backend/migrations/` and records them in `public.citedesk_migrations`. Use three-digit prefixes such as `001` for migration order. If a migration was already applied in the Supabase SQL Editor, check the existing schema before using the runner.
The first migration creates `public.users` with UUIDs, unique normalized emails, a password hash, and creation and update timestamps. Both timestamps default to the insert time. Future user updates will set `updated_at` explicitly. The table has Row Level Security enabled and is accessed through Express.

The second migration creates `public.documents`. It links each document to its owner and stores the original filename, a unique private storage key, and an ingestion status of `processing`, `ready`, or `failed`. RLS is enabled with no browser access policies. PostgreSQL prevents deleting a user while documents still reference that user, so the application can clean up stored files before removing the owner.

The third migration enables pgvector and creates `public.document_chunks`. Each chunk stores its document, PDF page number, position on that page, text, and a 1536-dimensional embedding for OpenAI's `text-embedding-3-small`. Row Level Security is enabled. Deleting a document row also deletes its chunks and embeddings.

The fourth migration records the embedding model on each document and allows 384- or 1,536-dimensional chunk vectors. It backfills the model for existing ready documents, which were indexed with OpenAI. It preserves the existing vectors.

For upload testing, run `npm run db:seed` against the development database after migrating. It creates `citedesk-dev@example.test` with a random password hash and prints the UUID. Repeating the seed keeps the same user ID. Seeding is disabled when `NODE_ENV=production`.

## Scope

This milestone covers service startup, the PostgreSQL connection, the users, documents, and document chunks migrations, and HTTP checks for service health, PDF extraction, private upload, and document indexing. The health endpoint reports process availability. Authentication, retrieval, and the frontend are later milestones.
