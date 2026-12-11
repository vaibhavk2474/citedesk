# CiteDesk

CiteDesk is a ViralLens take-home project for asking questions about private PDFs. Upload a PDF and ask in plain language. CiteDesk answers with page citations or tells you when it can’t find enough evidence.

The app uses TypeScript, Next.js, Tailwind CSS, and Express. Supabase Storage holds the PDFs, and PostgreSQL with pgvector stores the search index. A background worker extracts and indexes document text, and Gemini provides embeddings and generates answers.

## Live demo

- [Open CiteDesk](https://frontend-eta-lake-44.vercel.app/)
- [Check API health](https://citedesk-api.onrender.com/health)

### What to expect

- **First visit.** The API and PDF worker run as separate processes on the same free Render service. After a period of inactivity, the first request can take about a minute while the service wakes up. [Render free-tier limits](https://render.com/docs/free)
- **Uploading a PDF.** Larger files can take longer to upload and index. Wait for the document to show **Ready** before asking a question.
- **Getting an answer.** Answer generation can take longer while the worker is indexing. If a question times out or fails temporarily, retry it. When the document supports an answer, CiteDesk includes page citations you can check.

## Run locally

Both methods use a Supabase project with a private Storage bucket and a Gemini API key. To run the services individually, install Node.js 22 LTS (22.13 or later). For the container setup, install Docker with Compose.

### Configure the backend

Create `backend/.env` using `backend/.env.example` as a reference. Use the values from your own Supabase project and Gemini account.

| Variable | Local value |
| --- | --- |
| `PORT` | `5000` |
| `DATABASE_URL` | Supabase PostgreSQL connection URI with `sslrootcert=supabase-ca.crt` in its query string. |
| `SUPABASE_URL` | The Supabase project URL, such as `https://<project-ref>.supabase.co`. |
| `SUPABASE_SECRET_KEY` | A server-side API secret from the same Supabase project. |
| `SUPABASE_DOCUMENTS_BUCKET` | The private bucket name. The default is `documents`. |
| `GEMINI_API_KEY` | The key used for both embeddings and answers. |

Download your project's database CA certificate and save it as `backend/supabase-ca.crt`. Keep `backend/.env` out of Git. [PostgreSQL connection details](#postgresql-connection)

### Option 1 — Run each service individually

Open three terminals at the repository root.

1. **Express API.** Install dependencies and apply pending migrations, then start the API.

   ```sh
   cd backend
   npm ci
   npm run db:migrate
   npm run dev
   ```

2. **PDF worker.** It uses the same backend dependencies and environment.

   ```sh
   cd backend
   npm run worker:dev
   ```

3. **Next.js frontend.**

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

The frontend uses `http://localhost:5000` in development. If you run the API on a different port or test a production build locally, set `NEXT_PUBLIC_API_BASE_URL` in `frontend/.env.local`. If port 3000 is busy, start Next.js with `npm run dev -- --port 3100`. Include the frontend origin if you set a custom `FRONTEND_ORIGINS` allowlist.

### Option 2 — Run everything with Docker Compose

Reuse the same `backend/.env` and CA certificate. For a new database or after a schema update, run the migrations from the repository root.

```sh
docker compose run --rm --build backend npm run db:migrate
```

Start Next.js, Express, and the indexing worker together.

```sh
docker compose up --build
```

The browser uses `http://localhost:5000` for direct API calls. Compose sets `INTERNAL_API_BASE_URL` to `http://backend:5000` so Next.js can forward authentication requests inside the Docker network. Rebuild after changing dependencies or files copied by a Dockerfile.

### Verify either setup

1. Open [CiteDesk](http://localhost:3000) and check that [API health](http://localhost:5000/health) returns HTTP 200.
2. Create an account in the UI and upload a PDF. Wait for the document to show **Ready** to confirm the worker indexed it.
3. Ask a question with a known answer, open the citations, and check the cited page in the PDF.

## How it works

1. **Upload.** Express checks the signed-in user, saves the PDF to private Supabase Storage, and writes an indexing job to PostgreSQL. It returns as soon as the file and job are saved. The workspace polls for progress.
2. **Index.** The worker downloads the file, uses PDF.js to extract selectable text, and splits the text into chunks within each page. Gemini embeds those chunks. The worker saves the text, page numbers, and vectors in PostgreSQL and marks the PDF **Ready**.
3. **Ask.** Express checks that the selected PDF belongs to the user and is ready. It embeds the question with the document's model, then uses pgvector to find up to five passages from that PDF. Gemini gets the question and those passages. Express checks that every returned quote appears in its source passage and looks up the page numbers before sending the answer. If Gemini finds no support or the citation checks fail, the app shows **Insufficient evidence**.
4. **Replace or delete.** A replacement indexes in the background. The original remains available until the worker publishes the new index and retires the old one in the same transaction. Deleting a PDF blocks retrieval, cancels any pending indexing, and removes the stored file and its index. If cleanup needs another attempt, the app shows **Deletion pending**.

## Decisions and trade-offs

- **Use PostgreSQL for the queue and vector search.** The API can commit the queued status and job together, and the worker can retry an interrupted job after its lease expires. Exact vector search within one PDF keeps retrieval scoped to the selected file. A much larger index would warrant measuring query latency and queue load.
- **Index outside the upload request.** Once the file and job are saved, users can leave the page and come back to see progress. This adds a worker to deploy and means a PDF can be visible before it is ready for chat.
- **Check citations before showing the answer.** Returning the full answer gives the backend a chance to check every quoted excerpt. Users wait for generation and verification to finish. Showing progress is a better first step than streaming text that might fail verification.
- **Share one free Render service for the demo.** Express and the worker run in separate processes on the same instance to keep hosting costs down. They share CPU and memory, and both pause when the service sleeps. [Render free-tier limits](https://render.com/docs/free)

## What I left out

- **OCR, layout-aware table extraction, and other file formats.** The first version works with selectable PDF text. Scans and reliable table reading need their own extraction and testing work. Word documents and spreadsheets also need a source citation format that suits them.
- **PDF previews and links to the cited page.** The UI shows the quote and PDF page number. An inline preview needs to check ownership before serving the private file and jump to the right page.
- **Saved threads, follow-up context, and multi-document chat.** Each question uses one selected PDF. The visible conversation lasts until the page reloads. Saving it would also mean deciding what happens to old answers when their source is replaced or deleted.
- **Streaming.** I would start with progress updates during retrieval and generation. To stream answer text later, verify each paragraph and its citations before sending it, and make it clear in the UI if a later paragraph fails.
- **Resumable uploads and more worker concurrency.** The demo accepts PDFs up to 10 MiB. Larger files could use signed, resumable uploads directly to Storage. I would measure memory use and provider limits before raising concurrency.
- **Account recovery and email verification.** Sign-up, sign-in, and logout cover the demo. Password reset screens are present, but sending and validating single-use reset links is still pending, as is scheduled cleanup of expired sessions.

## Biggest risks

- **A quote can be accurate and the answer can still be wrong.** Citation checks confirm the quote appears in the source passage. Gemini can still miss an exception or draw the wrong conclusion from it. The demo's retrieval cutoff also lets weak matches through, and PDF.js can lose table row and column relationships. Check the source page before acting on an answer. Long, table-heavy PDFs still need live evaluation.
- **Third-party processing of private text.** Storage is private and Express scopes access to the signed-in owner. Gemini still receives document text for embeddings, and it receives the question and selected passages when generating an answer. The provider's data-use terms matter for sensitive files. [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing/#gemini-embedding-2)
- **Instructions hidden in a PDF.** The prompt treats the extracted text as untrusted and the backend checks the returned quotes. A model can still follow misleading instructions or cite a real but irrelevant passage. Quote matching alone can't verify that each claim follows from its citation.
- **Incomplete cleanup.** PostgreSQL and Storage can fail independently. A document pending deletion is blocked from chat while the worker retries cleanup. To verify deletion, check both the Storage object and PostgreSQL rows after the action finishes.
- **Capacity and provider limits.** Long PDFs, concurrent requests, and Gemini limits can delay indexing or cause requests to fail on the demo. Jobs survive restarts in PostgreSQL, but the worker needs the Render service to be awake to make progress.

## Run the API and worker on Render

The Free Node Web Service can run Express and the PDF worker together. The combined startup command stops the service if either process exits unexpectedly. Keep the deployed frontend pointed at the same API URL. [Render free service limits](https://render.com/docs/free)

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `node dist/service.js` |
| Health Check Path | `/health` |

If Root Directory is blank, prefix the Build and Start commands with `cd backend &&`. Keep the existing Supabase and Gemini environment variables in the dashboard. Run any pending migrations from `backend/` before deploying. [Render monorepo settings](https://render.com/docs/monorepo-support)

After redeploying, check the logs for both `CiteDesk backend listening` and `CiteDesk document worker is running.` Upload a PDF, wait for **Ready**, then ask a question about it.

The API and worker sleep together after 15 minutes without inbound traffic. The worker resumes polling when the service wakes and can reclaim interrupted jobs after their leases expire. [Render free service limits](https://render.com/docs/free)

For a hosted frontend, set `NEXT_PUBLIC_API_BASE_URL` in the frontend hosting dashboard to the Render backend URL, such as `https://your-api.onrender.com`. Use the base URL without `/api/v1`. Select the deployment environment you use and redeploy the frontend so its build gets the new value. Set `FRONTEND_ORIGINS` in Render to the exact frontend origin. The browser sends sign-up, sign-in, refresh, and logout to Next.js, which rewrites them to Render while keeping the refresh cookie on the frontend origin. Sign in again after switching from direct API auth so the browser gets the cookie for that origin. Document, chat, and profile API requests still go directly to Express. [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites)

## Frontend

Next.js App Router pages live in [frontend/src/app](frontend/src/app). The feature modules handle account forms and session refresh, document uploads and status polling, and chat with expandable page citations.

## Backend

Express routes and the indexing worker live in [backend/src](backend/src). Express handles sessions, document access, and chat. The worker extracts PDF text, builds embeddings, and processes pending cleanup. See the [API reference](API_REFERENCE.md) for endpoints, request examples, and verification steps.

### PostgreSQL connection

Use the Supabase session pooler URI for `DATABASE_URL` and include `sslrootcert=supabase-ca.crt`. Keep the certificate in `backend/`. Compose mounts it read-only, so the same relative path works for both local setups. See [the migration files](backend/migrations) and the [project guide](AGENTS.md) for schema details.

## AI setup

I used Codex during implementation and Claude chat to compare embedding options. [CLAUDE.md](CLAUDE.md) points to [AGENTS.md](AGENTS.md), which records the project rules, prompt examples, and verification steps. [AI_WRONG.md](AI_WRONG.md) shows what happened when an early version cited a real quote that didn’t answer the question.
