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

## Run the frontend

From the repository root, install and run the Next.js app.

```sh
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for sign-in. The frontend also has `/sign-up`, `/forgot-password`, `/reset-password`, and a workspace at `/workspace`. If port 3000 is unavailable, use `npm run dev -- --port 3100` and open the same routes on port 3100.

The account forms validate input in the browser and show a preview notice on valid submission. Authentication and password-reset emails are pending. The workspace is open for preview. Use the header theme button to switch between light and dark mode. The frontend initially follows the system preference and remembers your choice in the browser.

The workspace loads the user’s document list from Express, including files uploaded in earlier sessions. On mobile, use **Documents** to open the list. **Upload PDF** opens a dialog for one PDF of up to 10 MiB. The dialog closes after submission, and the sidebar tracks uploading and indexing. Open **Document details** from a row’s `⋯` button to see its status and available metadata. Upload-specific size, page count, and error details are available for the current session. Use **Refresh** to check the list again.

Open `/workspace?userId=YOUR_USER_UUID` with the UUID of an existing user. The workspace sends that ID when listing and uploading PDFs. It calls Express at `http://localhost:5000` by default. Override `NEXT_PUBLIC_API_BASE_URL` in `frontend/.env.local` if Express uses a different address. Express allows local frontend origins on ports 3000 and 3100 in development. Set `FRONTEND_ORIGINS` in `backend/.env` to a comma-separated list of allowed browser origins for other setups. Restart both services after changing their configuration.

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

## List documents

Copy an existing user UUID from `public.users` or use the UUID printed by `npm run db:seed`. Pass it as `userId` on listing, upload, and chat requests. These routes accept the supplied UUID in every environment. Caller authentication is pending, so anyone who can reach the API and knows a user’s UUID can access that user’s documents.

```sh
curl -i "http://localhost:5000/api/v1/documents?userId=YOUR_USER_UUID"
```

The list returns HTTP 200 with a `documents` array ordered newest first. Each entry includes `documentId`, `filename`, `status`, `embeddingModel`, `createdAt`, and `updatedAt`. A user with no documents gets an empty array.

All three routes return `400 invalid_user_id` for a missing, malformed, or repeated `userId`, or `404 user_not_found` for a UUID absent from the users table.

## Upload a PDF

Create a private Supabase Storage bucket called `documents`. In `backend/.env`, set `SUPABASE_URL` to the project root URL (`https://<project-ref>.supabase.co`) and paste the full `sb_secret_` API key from Supabase Project Settings > API Keys into `SUPABASE_SECRET_KEY`. The S3 endpoint and credentials use a separate API. If the bucket has a different name, set `SUPABASE_DOCUMENTS_BUCKET`. Keep the secret key on the server.

Apply the database migrations, then select an embedding provider using the settings below. Start the backend and send one PDF of up to 10 MiB as the multipart `file` field.

```sh
curl -i -F "file=@sample.pdf" "http://localhost:5000/api/v1/documents?userId=YOUR_USER_UUID"
```

A successful upload returns HTTP 201 with a `ready` status, document ID, filename, file size, chunk count, embedding model, and extracted text by page. Supabase Storage holds the original PDF and `public.documents` holds the owner and storage key. Page numbers start at 1, and blank pages keep their positions. A missing file returns 400, a non-PDF returns 415, and an oversized file returns 413. A corrupt or password-protected PDF or one with no selectable text returns 422 with a specific error code.

Image-only pages require OCR. The API reports invalid Storage settings, rejected credentials, missing buckets, and public buckets before creating a document. A failed storage upload marks the document `failed`. Indexing runs in the upload request. If it fails after the PDF is stored, the API returns the document ID and keeps the original private. PostgreSQL rolls back any partial chunk writes.

## Ask a PDF a question

Send `POST http://localhost:5000/api/v1/chat?userId=YOUR_USER_UUID` with `Content-Type: application/json`. Use the same user UUID as the upload and replace the example body value with the returned `documentId`.

```json
{
  "documentId": "6329303a-e54e-46ff-af60-54aac8d6efb5",
  "question": "What is the notice period?"
}
```

The question must have 1–2,000 characters after trimming. JSON bodies are limited to 16 KiB. Express verifies that the selected document belongs to the requested owner.

For an owned, ready document, the backend embeds the question using the embedding model recorded at upload time. Set the key for that model even if `EMBEDDING_PROVIDER` now selects a different model for new uploads. OpenAI or Gemini receives the question when the selected document uses its model. Transformers.js embeds the question on the server. MiniLM also caps the question at 256 model tokens, including special tokens.

| HTTP status | Result |
| --- | --- |
| 200 | Returns `documentId` and the stored `embeddingModel`. The status is `answered` with an `answer`, its PDF `citations`, and up to five matching `passages`, or `insufficient_evidence` with a message and empty `citations` and `passages` arrays. |
| 400 | Malformed JSON, invalid document UUID, or invalid question. |
| 404 | The document is missing or belongs to another owner. Both cases return `document_not_found`. |
| 409 | The owned document is still indexing (`document_processing`) or indexing failed (`document_failed`). |
| 413 | The JSON body exceeds 16 KiB. |
| 415 | The request is missing an application/json body. |
| 500 | The document lookup or passage search failed. |
| 503 | Embedding failed (`query_embedding_failed` or `embedding_credits_exhausted`), or the answer provider is unavailable (`answer_generation_failed`). |
| 504 | Gemini exceeded the configured local generation deadline (`answer_generation_timeout`). |

Each passage contains `chunkId`, `pageNumber` (starting at 1), `chunkIndex` (starting at 0 within a page), `content`, and `distance`. PostgreSQL uses exact cosine distance within the selected document, with smaller distances ranking first. Ties use page and chunk order.

The route currently keeps passages with a cosine distance of 0.9 or less. An empty result or a result with only weaker matches produces `insufficient_evidence` before generation. The cutoff is a starting heuristic shared by all three embedding models.

Gemini and local synthesis mode write a short answer in their own words and supply verbatim evidence for each paragraph. The default local mode selects verbatim excerpts and displays them as the answer. Both modes receive system instructions and a JSON user message containing the question and numbered passages. Express verifies each quote against its source after normalizing whitespace and reads the citation's `pageNumber` and `chunkId` from the database result. The frontend shows the answer above one expandable list of deduplicated citations. Empty answers, missing evidence for a paragraph, malformed output, and unverifiable quotes produce `insufficient_evidence`. Quote verification confirms that the evidence appears in the PDF. The model can still misinterpret a real quote or omit a qualifier, so check cited pages for decisions that depend on the exact wording.

### Answer provider

Set `GENERATION_PROVIDER` in `backend/.env` and restart the backend. This setting is independent of `EMBEDDING_PROVIDER` and changing it does not require re-indexing.

| Setting | Model | Setup |
| --- | --- | --- |
| `transformers` (default) | Qwen2.5-0.5B-Instruct via Transformers.js | Reuses the non-empty `TRANSFORMERS_API_KEY` placeholder and optional `TRANSFORMERS_CACHE_DIR`. Runs on the backend CPU. The first answer may take longer while the roughly 786 MB model downloads. The local model can abstain on answerable questions when its output fails quote validation. |
| `gemini` | Gemini 3.5 Flash-Lite (default) | Reuses `GEMINI_API_KEY`. Sends the question and matching passages to Google's API. |

To try local synthesis, set the following variables in `backend/.env` and restart Express.

```ini
GENERATION_PROVIDER=transformers
TRANSFORMERS_API_KEY=local-development
TRANSFORMERS_GENERATION_MODEL=onnx-community/Qwen2.5-1.5B-Instruct
TRANSFORMERS_GENERATION_MODE=synthesis
```

Use a Transformers.js text-generation model that ships q4 ONNX weights. The first local answer loads the model and downloads missing files into the Transformers.js cache. Qwen2.5-1.5B-Instruct's q4 weights use about 1.8 GB of disk space. Local generation memory and response time also depend on the amount of retrieved text. To restore the previous local setup, clear the model and mode overrides so they default to Qwen2.5-0.5B-Instruct and `excerpts`. Existing document embeddings work with either local model and either answer mode. [Qwen 1.5B ONNX files](https://huggingface.co/onnx-community/Qwen2.5-1.5B-Instruct/tree/main/onnx)

Set `GEMINI_GENERATION_MODEL` in `backend/.env` to use a Gemini model that supports structured JSON output, then restart Express. Use the model ID, for example `gemini-3.5-flash-lite`. Successful answers include the selected `generationModel`. Existing document embeddings remain usable.

The browser waits up to five minutes for the complete chat response. Express gives Gemini up to two minutes for answer generation by default. Override that limit with `GEMINI_GENERATION_TIMEOUT_MS` in `backend/.env` and restart Express. On generation failures, Express logs the provider, failure category, and upstream HTTP status when available. Prompts, PDF excerpts, and keys stay out of those logs.

Both providers receive PDF text as untrusted data and have no tools. The answer stays plain text and the backend supplies page numbers.

[Qwen ONNX model](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/blob/main/onnx/model_q4.onnx) · [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

## Text embeddings

CiteDesk supports three embedding providers. Set `EMBEDDING_PROVIDER` in `backend/.env` to select one provider for new uploads, then restart Express or recreate the Docker container. The default is OpenAI when the setting is blank or unset. Set the key for the provider you select.

| Provider | Model and vector size | Setup | Trade-off |
| --- | --- | --- | --- |
| `openai` | `text-embedding-3-small`, 1,536 values | `OPENAI_API_KEY` | Batches run on hosted infrastructure and the model supports longer inputs. Requires API credits and sends extracted text to OpenAI. |
| `gemini` | `gemini-embedding-2`, 1,536 values | `GEMINI_API_KEY` | Hosted free-tier option for sample PDFs. Google lists free-tier inputs as usable to improve its products, which matters for private reviewer documents. |
| `transformers` | `Xenova/all-MiniLM-L6-v2`, 384 values | `TRANSFORMERS_API_KEY` (any non-empty text), optional `TRANSFORMERS_CACHE_DIR` | Runs in the Express process on CPU and keeps embedding inputs there. The pinned model downloads on first use and can be cached. |

[OpenAI embedding model](https://developers.openai.com/api/docs/models/text-embedding-3-small) · [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data) · [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing/#gemini-embedding-2) · [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

### Use Transformers.js without paid API access

For CiteDesk's take-home demo, use Transformers.js to generate embeddings without an API subscription, prepaid credits, or a hosted free-tier quota. Express generates embeddings on its own host. Supabase still stores the original PDFs, chunk text, and vectors.

```ini
EMBEDDING_PROVIDER=transformers
TRANSFORMERS_API_KEY=local-development
```

`TRANSFORMERS_API_KEY` is a local configuration placeholder. CiteDesk checks that it contains non-empty text. It does not authenticate a user or get sent to a provider. OpenAI and Gemini require real API keys from their respective services.

The vector size is the number of values the model uses to represent one passage. More dimensions increase storage and can increase comparison cost. Retrieval quality depends on how well the model finds the relevant passage.

### PDF and retrieval decisions

PDF.js extracts selectable text before any provider is called. Every chunk stays on one PDF page so an answer can cite the original page. The hosted models use windows of up to 600 source tokens with about 80 tokens of overlap. MiniLM uses smaller windows and checks them with its own tokenizer, since the model truncates inputs beyond 256 tokens by default. These choices keep headings and nearby text together while limiting input size.

Changing the embedding model affects how passages rank. Scans need OCR, and table accuracy depends on retaining the relationship between rows and columns during extraction. Evaluate provider choices on a policy PDF and a table-heavy PDF by checking whether the expected passage is retrieved and the page number can be verified. OpenAI is an option when API credits are available and hosted inference or longer input windows matter.

### Switching providers

Apply migration `004` before uploading with this version. The chosen provider applies to new uploads. CiteDesk records the model on each ready document and preserves older OpenAI embeddings. For chat retrieval, embed each question with the model recorded on the selected document. Even models with the same vector size produce embeddings that shouldn't be compared across models. Existing files that need to switch models require re-indexing, which the upload endpoint does not do automatically. When serving existing documents indexed with a hosted provider, keep that provider's credential available.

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

This milestone covers service startup, the PostgreSQL connection, the users, documents, and document chunks migrations, private PDF upload and indexing, cited answers from one owned document, and the Next.js starter. The health endpoint reports process availability. Frontend upload and chat integration, authentication, and end-to-end evaluation are later milestones.
