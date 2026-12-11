# CiteDesk

CiteDesk is a ViralLens take-home project for chatting with private documents. It uses a Next.js frontend and an Express API in TypeScript.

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
npm run db:migrate
npm run dev
```

For a compiled build, run `npm run build` followed by `npm start` from `backend/`. The service defaults to port 5000. To change it locally, edit `PORT` in `backend/.env`.

## Run the frontend

From the repository root, install and run the Next.js app.

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for sign-in. The frontend also has `/sign-up`, `/forgot-password`, `/reset-password`, and a workspace at `/workspace`. If port 3000 is unavailable, use `npm run dev -- --port 3100` and open the same routes on port 3100.

Create an account with a display name, email address, and password, or sign in with an existing account. The workspace requires a session. The avatar menu opens your profile and lets you log out. Edit your display name from Profile. Password reset is pending. The header theme button switches between light and dark mode.

The workspace loads the user’s document list from Express, including files uploaded in earlier sessions. On mobile, use **Documents** to open the list. **Upload PDF** opens a dialog for one PDF of up to 10 MiB. The dialog closes after submission, and the sidebar tracks uploading and indexing. Open **Document details** from a row’s `⋯` button to see its status and available metadata. Upload-specific size, page count, and error details are available for the current session. Use **Refresh** to check the list again.

The frontend calls Express at `http://localhost:5000` by default. Set `NEXT_PUBLIC_API_BASE_URL` in `frontend/.env.local` to change it. For local testing, use the same hostname on both sides, such as `localhost:3000` and `localhost:5000`, so the browser can send the refresh cookie. In production, serve both apps with HTTPS on the same site and set `FRONTEND_ORIGINS` in `backend/.env` to the exact frontend origins. Express allows local origins on ports 3000 and 3100 in development.

Only ready files can be selected. The chat composer sends the question and selected document ID to Express. The workspace shows the complete answer and expandable citations, or an insufficient-evidence message. Failed questions can be retried in place. Switching files preserves each conversation for the current browser session. Refreshing the page reloads the document list and clears chat history.

Run `npm run lint` and `npm run build` from `frontend/` to verify the frontend.

## Backend structure

- `backend/src/app.ts` configures Express and registers routes.
- Route files attach validators, middleware, and controllers. Controllers send successful responses. Provider calls and question answering live in services, and repositories own database queries.
- `backend/src/errors/app.error.ts` defines the public API error shape. The final middleware in `app.ts` sends error responses, including a JSON `404 route_not_found` for unmatched routes.
- `backend/src/server.ts` starts the server and handles shutdown. On SIGINT or SIGTERM, it stops accepting requests, lets active requests finish, then closes the PostgreSQL pool. Shutdown has a 10-second deadline.
- `backend/src/config/env.ts` loads and validates environment variables.
- `backend/src/db/database.pool.ts` exports one PostgreSQL pool per server process. Database code imports the same `pool` for queries.
- `backend/src/chat/` validates requests, embeds questions, and retrieves passages from the selected document. `backend/src/generation/` selects and verifies excerpts for the cited answer.

## Accounts and access

Account routes below are relative to `/api/v1`. For API testing, send `X-CiteDesk-Auth: 1` on account POST requests and preserve the refresh cookie in the client.

| Method and path | Input and result |
| --- | --- |
| `POST /auth/sign-up` | JSON with `displayName`, `email`, and `password`. Returns 201 with `user` and `accessToken` and sets the refresh cookie. |
| `POST /auth/sign-in` | JSON with `email` and `password`. Returns 200 with `user` and `accessToken` and sets the refresh cookie. |
| `POST /auth/refresh` | Uses the refresh cookie. Returns 200 with a new access token and rotates the cookie. |
| `POST /auth/logout` | Revokes the cookie's session and clears the cookie. Returns 204. |
| `GET /auth/me` | Uses the bearer access token. Returns the current user's profile. |
| `PATCH /auth/me` | Uses the bearer access token and JSON with `displayName`. Returns the updated profile. |

The access token lasts up to 15 minutes and stays in browser memory. A seven-day refresh session restores access on reload. The refresh token stays in an HttpOnly, SameSite=Strict cookie with Secure enabled in production. PostgreSQL stores only hashes of both tokens. Reusing a rotated refresh token after a five-second concurrency window revokes that session. Within the window, the API returns 409 and issues no token. The frontend coordinates refreshes across tabs with Web Locks where available and retries once on that conflict. Logout revokes access tokens for that session immediately.

Passwords use bcrypt with cost 12. New passwords require at least 10 characters and must fit within bcrypt's 72-byte limit. Signup and login share a per-IP rate limit in the Express process. Multiple backend replicas would need a shared limiter. Password reset, email verification, and scheduled cleanup of expired sessions are outside this milestone.

## List documents

Send the access token from signup or login as a bearer credential. Express derives the document owner from that token for list, upload, and chat.

```sh
curl -i -H "Authorization: Bearer YOUR_ACCESS_TOKEN" "http://localhost:5000/api/v1/documents"
```

The list returns HTTP 200 with a `documents` array ordered newest first. Each entry includes `documentId`, `filename`, `status`, `embeddingModel`, `createdAt`, and `updatedAt`. A user with no documents gets an empty array.

All three routes return `401 session_expired` if the access token is missing, invalid, or expired.

## Upload a PDF

Create a private Supabase Storage bucket called `documents`. In `backend/.env`, set `SUPABASE_URL` to the project root URL (`https://<project-ref>.supabase.co`) and paste the full `sb_secret_` API key from Supabase Project Settings > API Keys into `SUPABASE_SECRET_KEY`. The S3 endpoint and credentials use a separate API. If the bucket has a different name, set `SUPABASE_DOCUMENTS_BUCKET`. Keep the secret key on the server.

Apply the database migrations, then select an embedding provider using the settings below. Start the backend and send one PDF of up to 10 MiB as the multipart `file` field.

```sh
curl -i -H "Authorization: Bearer YOUR_ACCESS_TOKEN" -F "file=@sample.pdf" "http://localhost:5000/api/v1/documents"
```

A successful upload returns HTTP 201 with a `ready` status, document ID, filename, file size, chunk count, embedding model, and extracted text by page. Supabase Storage holds the original PDF and `public.documents` holds the owner and storage key. Page numbers start at 1, and blank pages keep their positions. A missing file returns 400, a non-PDF returns 415, and an oversized file returns 413. A corrupt or password-protected PDF or one with no selectable text returns 422 with a specific error code.

Image-only pages require OCR. The API reports invalid Storage settings, rejected credentials, missing buckets, and public buckets before creating a document. A failed storage upload marks the document `failed`. Indexing runs in the upload request. If it fails after the PDF is stored, the API returns the document ID and keeps the original private. PostgreSQL rolls back any partial chunk writes.

## Ask a PDF a question

Send `POST http://localhost:5000/api/v1/chat` with `Content-Type: application/json` and your bearer access token. Replace the example document ID with the value returned by upload.

```json
{
  "documentId": "6329303a-e54e-46ff-af60-54aac8d6efb5",
  "question": "What is the notice period?"
}
```

The question must have 1–2,000 characters after trimming. JSON bodies are limited to 16 KiB. Express verifies that the selected document belongs to the requested owner.

For an owned, ready document, the backend checks that its stored provider and model match the active Gemini embedding adapter before embedding the question.

| HTTP status | Result |
| --- | --- |
| 200 | Returns `documentId`, the stored `embeddingModel`, and `generationModel`. The generation field is `null` if no passages qualified for generation. The status is `answered` with an `answer`, PDF `citations`, and up to five matching `passages`, or `insufficient_evidence` with a message and empty arrays. |
| 400 | Malformed JSON, invalid document UUID, or invalid question. |
| 404 | The document is missing or belongs to another owner. Both cases return `document_not_found`. |
| 409 | The document is still indexing (`document_processing`), indexing failed (`document_failed`), or it uses an inactive embedding model (`document_reindex_required`). |
| 413 | The JSON body exceeds 16 KiB. |
| 415 | The request is missing an application/json body. |
| 500 | The document lookup or passage search failed. |
| 503 | Question embedding failed (`query_embedding_failed`) or the answer provider is unavailable (`answer_generation_failed`). |
| 504 | The generation provider exceeded its deadline (`answer_generation_timeout`). |

Each passage contains `chunkId`, `pageNumber` (starting at 1), `chunkIndex` (starting at 0 within a page), `content`, and `distance`. PostgreSQL uses exact cosine distance within the selected document, with smaller distances ranking first. Ties use page and chunk order.

Passages must pass the chat service's cosine-distance cutoff. If none qualify, chat returns `insufficient_evidence` before generation. The cutoff is shared across embedding models.

Gemini writes a short answer with verbatim evidence for each paragraph. Express verifies each quote against its source after normalizing whitespace and takes page numbers and chunk IDs from the database. The frontend shows the answer above one expandable list of deduplicated citations. Missing evidence, malformed output, and unverifiable quotes produce `insufficient_evidence`. The model can misinterpret a real quote or omit a qualifier, so check cited pages for decisions that depend on the exact wording.

### Gemini models

Set `GEMINI_API_KEY` in `backend/.env`. Gemini Embedding 2 indexes PDFs and embeds questions in 1,536 dimensions. Gemini 3.5 Flash-Lite generates answers by default. You can set `GEMINI_GENERATION_MODEL` to a Gemini model that supports structured JSON output, then restart Express. Changing the answer model keeps existing indexes usable.

Apply migration `006` if it is pending. It records the provider next to the embedding model without rewriting stored vectors. Existing Gemini Embedding 2 PDFs work with the current setup. To chat with a PDF indexed by an inactive model, upload it again to create a Gemini index. Legacy provider environment settings have no effect.

The browser waits up to five minutes for a chat response. The Gemini generation deadline defaults to two minutes and can be configured with `GEMINI_GENERATION_TIMEOUT_MS`. Gemini receives the question and retrieved passages as untrusted data. CiteDesk verifies quotes and supplies page numbers. [Gemini models](https://aistudio.google.com/docs/models) · [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing/#gemini-embedding-2)

### PDF and retrieval decisions

PDF.js extracts selectable text before Gemini is called. Chunks stay within one PDF page and use windows of up to 600 tokens with about 80 tokens of overlap. This keeps headings close to related text and makes page citations possible. Scanned PDFs need OCR. Table accuracy depends on how well extraction preserves row and column relationships. Verify the expected passage and page on both an ordinary policy PDF and a table-heavy PDF.

Provider bindings live in `backend/src/providers/ai.providers.ts`. To enable another provider, add its adapter and update the binding there. Keep the indexing workflow, retrieval, answer parsing, and citation checks shared. A different embedding model also needs compatible database constraints and a new index for existing PDFs.

## PostgreSQL connection

Set `DATABASE_URL` in `backend/.env` to the Supabase Session pooler URI. The backend uses `pg` with verified TLS. Startup requires the URL and runs `SELECT 1` on the shared pool before opening the HTTP port.

Download the CA certificate from your Supabase project's Database Settings and save it as `backend/supabase-ca.crt`. Add `sslrootcert=supabase-ca.crt` to the query string of `DATABASE_URL`. Both local npm and Compose use that relative path. Compose mounts the certificate read-only at `/app/supabase-ca.crt` and loads `backend/.env`. Keep `backend/.env` out of Git.

## Database migrations

With `backend/.env` configured and dependencies installed, run `npm run db:migrate` from `backend/`. It applies pending numbered SQL files from `backend/migrations/` and records them in `public.citedesk_migrations`. Use three-digit prefixes such as `001` for migration order. If a migration was already applied in the Supabase SQL Editor, check the existing schema before using the runner.
The first migration creates `public.users` with UUIDs, unique normalized emails, a password hash, and creation and update timestamps. Both timestamps default to the insert time. Future user updates will set `updated_at` explicitly. The table has Row Level Security enabled and is accessed through Express.

The second migration creates `public.documents`. It links each document to its owner and stores the original filename, a unique private storage key, and an ingestion status of `processing`, `ready`, or `failed`. RLS is enabled with no browser access policies. PostgreSQL prevents deleting a user while documents still reference that user, so the application can clean up stored files before removing the owner.

The third migration enables pgvector and creates `public.document_chunks`. Each chunk stores its document, PDF page number, position on that page, text, and a 1536-dimensional embedding for OpenAI's `text-embedding-3-small`. Row Level Security is enabled. Deleting a document row also deletes its chunks and embeddings.

The fourth migration records the embedding model on each document and allows 384- or 1,536-dimensional chunk vectors. It backfills the model for existing ready documents, which were indexed with OpenAI. It preserves the existing vectors.

The fifth migration adds display names and the session and token tables. Existing users and document ownership are preserved. Sign up through the frontend to create a test account with a known password. The older `db:seed` command creates a development fixture with a random, undisclosed password.

The sixth migration records the embedding provider alongside the model and backfills the provider on existing documents. It preserves all stored vectors.

## Test signup and private document access

1. Run the migrations and start both apps. Visit `/workspace` in a signed-out browser. Confirm it redirects to sign-in.
2. Create account A, upload a small PDF, ask a question, and confirm the source opens. Refresh the page and confirm the PDF list reloads while the account stays signed in.
3. Open the avatar menu, update the display name, and reload to check that it persists. Try a wrong password and a duplicate signup to check the error states.
4. Let an access token age past 15 minutes, then refresh the document list. In DevTools, expect a 401 on the old token, one `/auth/refresh` request, and a successful retry. Repeat from two tabs to check refresh coordination.
5. Create account B in a separate browser profile. Its list should be empty. In Postman, sign in as B and call chat with B's bearer token and A's document ID. Expect `404 document_not_found`. A document request with no bearer token should return 401, even with a `userId` in the URL.
6. Log out in account A's browser. Confirm both tabs return to sign-in. A previously issued token from A's revoked session should return 401 when used again.

## Scope

CiteDesk supports account signup, sign-in, sessions, profiles, private PDF upload and indexing, and cited chat over one owned PDF. Document replacement, deletion, and evaluation on long table-heavy PDFs are pending.
