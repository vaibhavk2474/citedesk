# CiteDesk API reference

The Express API runs at `http://localhost:5000` locally. Use the [Render API](https://citedesk-api.onrender.com/health) for the hosted demo. The examples use placeholders such as `YOUR_ACCESS_TOKEN`, `YOUR_DOCUMENT_UUID`, and `sample.pdf`. Replace them with a test account's token, an owned document ID, and a local PDF. See the [README](README.md) to start the app.

`GET /health` returns HTTP 200 with `{"status":"ok","service":"citedesk-backend"}`. The other routes start with `/api/v1`.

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

For direct API testing, put credentials for a test account in a local file called `sign-in.json` with `email` and `password` fields. Sign up in the UI first if you need an account.

```sh
curl -i -c citedesk-cookies.txt \
  -H "X-CiteDesk-Auth: 1" -H "Content-Type: application/json" \
  --data @sign-in.json http://localhost:5000/api/v1/auth/sign-in
```

Copy the returned `accessToken` into the bearer-token examples. Use `-b citedesk-cookies.txt -c citedesk-cookies.txt` with curl when testing refresh or logout, so the client reads and updates the saved cookie. Keep the credentials and cookie files out of Git.

The access token lasts up to 15 minutes and stays in browser memory. A seven-day refresh session restores access on reload. The refresh token stays in an HttpOnly, SameSite=Strict cookie with Secure enabled in production. PostgreSQL stores only hashes of both tokens. Reusing a rotated refresh token after a five-second concurrency window revokes that session. Within the window, the API returns 409 and issues no token. The frontend coordinates refreshes across tabs with Web Locks where available and retries once on that conflict. Logout revokes access tokens for that session immediately.

Passwords use bcrypt with cost 12. New passwords require at least 10 characters and must fit within bcrypt's 72-byte limit. Signup and login share a per-IP rate limit in the Express process. Multiple backend replicas would need a shared limiter. Password reset, email verification, and scheduled cleanup of expired sessions are outside this milestone.

## List documents

Send the access token from signup or login as a bearer credential. Express derives the document owner from that token for list, upload, and chat.

```sh
curl -i -H "Authorization: Bearer YOUR_ACCESS_TOKEN" "http://localhost:5000/api/v1/documents"
```

The list returns HTTP 200 with a `documents` array ordered newest first. Each entry includes `documentId`, `filename`, `status`, `embeddingModel`, `createdAt`, and `updatedAt`. A user with no documents gets an empty array.

Protected routes return `401 session_expired` if the access token is missing, invalid, or expired.

## Upload a PDF

Create a private Supabase Storage bucket called `documents`. In `backend/.env`, set `SUPABASE_URL` to the project root URL (`https://<project-ref>.supabase.co`) and paste the full `sb_secret_` API key from Supabase Project Settings > API Keys into `SUPABASE_SECRET_KEY`. The S3 endpoint and credentials use a separate API. If the bucket has a different name, set `SUPABASE_DOCUMENTS_BUCKET`. Keep the secret key on the server.

Apply the database migrations and configure Gemini in the backend environment. Start the backend and send one PDF of up to 10 MiB as the multipart `file` field.

```sh
curl -i -H "Authorization: Bearer YOUR_ACCESS_TOKEN" -F "file=@sample.pdf" "http://localhost:5000/api/v1/documents"
```

A successful upload returns HTTP 202 with `queued`, the document ID, filename, and file size. Express buffers the multipart PDF within the 10 MiB limit and writes the bytes to private Supabase Storage. PostgreSQL stores the storage key and indexing job. A missing file returns 400, a non-PDF returns 415, and an oversized file returns 413.

The worker downloads one PDF at a time, extracts page text, builds embeddings, and commits the chunks, page count, and ready status in one transaction. Corrupt, password-protected, and textless PDFs become **Failed** with a reason. Temporary indexing failures get up to three attempts. A worker restart leaves jobs in PostgreSQL. An expired lease lets another worker retry, and the old lease cannot publish its results. Image-only pages still require OCR.

If a Storage write could not be confirmed, Express returns `502 document_upload_pending` with the document ID. The worker later checks whether the object arrived and either queues it or marks the upload failed. A connection dropped before Express receives the multipart bytes still needs a new upload. To test restart recovery, stop the worker, upload a PDF, and refresh the workspace. The PDF should stay queued. Restart the worker and check that the sidebar reaches **Ready**.

## Delete a PDF

Open the document's `⋯` menu, choose **Delete PDF**, and confirm. Express marks the owned document `deleting` so it can no longer be used for chat, removes the original from Supabase Storage, and deletes the document row. PostgreSQL cascades that deletion to the document's chunks and vectors.

```sh
curl -i -X DELETE -H "Authorization: Bearer YOUR_ACCESS_TOKEN" "http://localhost:5000/api/v1/documents/YOUR_DOCUMENT_UUID"
```

A completed deletion returns 204. A missing or foreign document returns `404 document_not_found`. Queued or indexing PDFs can be deleted, which cancels the job and prevents the worker from saving results. If the Storage upload is still uncertain, DELETE returns 202 with `deleting` and the worker finishes cleanup after a short grace period. If storage removal or database cleanup fails, the document stays in **Deletion pending** and can be retried from its details. Permanent deletion requires an unversioned bucket. [Supabase object deletion](https://supabase.com/docs/guides/storage/management/delete-objects)

To verify, upload a PDF, save its document ID, delete it, and reload. Confirm it disappeared from the list, chat returns 404 for its ID, the object key is absent from Storage, and the document and chunk rows are absent from PostgreSQL. Repeat with a second account's token and confirm the PDF is still available to its owner after the 404.

## Replace a PDF

Open **Document details → Replace PDF** for a ready document and choose the incoming file. Explicit replacement links the two files. Ordinary uploads remain separate even if the filenames match.

```sh
curl -i -H "Authorization: Bearer YOUR_ACCESS_TOKEN" -F "file=@revised.pdf" "http://localhost:5000/api/v1/documents/YOUR_DOCUMENT_UUID/replace"
```

The route returns 202 and queues the new PDF under its own document ID and private Storage key. The original stays available during indexing. The sidebar shows replacement progress after refresh, and chat explains that it is still using the current PDF. A failed replacement shows its error and offers a retry while the current PDF stays ready.

The worker makes the switch in one database transaction. It publishes the new index and retires the old document together, so a chat request using the old ID returns 404 after the switch. The workspace opens a fresh chat if you were viewing the old version. The confirmation appears in that chat. The worker then removes the retired PDF from Storage and deletes its chunks. Cleanup failures retry without making the retired document visible. Deleting the current PDF during replacement cancels the draft.

To test, upload a PDF with a 30-day deadline and replace it with one that says 60 days. Refresh while the replacement indexes and confirm the sidebar still shows the pending replacement. Ask again when it is ready and check for a 60-day answer with a citation from the new PDF. Try a corrupt replacement and verify the previous copy still answers.

## Ask a PDF a question

Send `POST http://localhost:5000/api/v1/chat` with `Content-Type: application/json` and your bearer access token. Replace the example document ID with the value returned by upload.

```json
{
  "documentId": "YOUR_DOCUMENT_UUID",
  "question": "What is the notice period?"
}
```

The question must have 1–2,000 characters after trimming. JSON bodies are limited to 16 KiB. Express verifies that the selected document belongs to the requested owner.

For an owned, ready document, the backend checks that its stored provider and model match the active Gemini embedding adapter before embedding the question.

| HTTP status | Result |
| --- | --- |
| 200 | Returns `documentId`, the stored `embeddingModel`, and `generationModel`. The generation field is `null` if no passages qualified for generation. The status is `answered` with an `answer`, PDF `citations`, and up to five matching `passages`, or `insufficient_evidence` with a message and empty arrays. |
| 400 | Malformed JSON, invalid document UUID, or invalid question. |
| 404 | The document is missing, belongs to another owner, or is pending deletion. All return `document_not_found`. |
| 409 | The document is still indexing (`document_processing`), indexing failed (`document_failed`), or it uses an inactive embedding model (`document_reindex_required`). |
| 413 | The JSON body exceeds 16 KiB. |
| 415 | The request is missing an application/json body. |
| 500 | The document lookup or passage search failed. |
| 503 | Question embedding failed (`query_embedding_failed`) or the answer provider is unavailable (`answer_generation_failed`). |
| 504 | The generation provider exceeded its deadline (`answer_generation_timeout`). |

Each passage contains `chunkId`, `pageNumber` (starting at 1), `chunkIndex` (starting at 0 within a page), `content`, and `distance`. PostgreSQL uses exact cosine distance within the selected document, with smaller distances ranking first. Ties use page and chunk order.

The demo uses a cosine-distance cutoff of 10, so it generally passes even weak matches among the top-ranked passages to generation. If no passages are returned, chat responds with `insufficient_evidence` without calling the answer model.

Gemini writes a structured answer with verbatim evidence for each paragraph. Express waits for that complete result, checks each quote against its retrieved passage after normalizing whitespace, and takes page numbers and chunk IDs from the database. It sends the answer and deduplicated citations together in one JSON response. This lets CiteDesk show `insufficient_evidence` when the result is malformed, has missing evidence, or contains a quote it cannot verify. A valid quote confirms that the text appears on the cited page. Gemini can still misinterpret that text or omit a qualifier, so check the cited pages for decisions that depend on the exact wording.

### Gemini models

Set `GEMINI_API_KEY` in `backend/.env`. Gemini Embedding 2 indexes PDFs and embeds questions in 1,536 dimensions. Gemini 3.5 Flash-Lite generates answers by default. You can set `GEMINI_GENERATION_MODEL` to a Gemini model that supports structured JSON output, then restart Express. Changing the answer model keeps existing indexes usable.

Apply migration `006` if it is pending. It records the provider next to the embedding model without rewriting stored vectors. Existing Gemini Embedding 2 PDFs work with the current setup. To chat with a PDF indexed by an inactive model, upload it again to create a Gemini index. Legacy provider environment settings have no effect.

The browser waits up to five minutes for a chat response. The Gemini generation deadline defaults to two minutes and can be configured with `GEMINI_GENERATION_TIMEOUT_MS`. Gemini receives the question and retrieved passages as untrusted data. CiteDesk verifies quotes and supplies page numbers. [Gemini models](https://aistudio.google.com/docs/models) · [Gemini pricing and data use](https://ai.google.dev/gemini-api/docs/pricing/#gemini-embedding-2)

### PDF and retrieval decisions

PDF.js extracts selectable text before Gemini is called. Chunks stay within one PDF page and use windows of up to 600 tokens with about 80 tokens of overlap. This keeps headings close to related text and makes page citations possible. Scanned PDFs need OCR. Table accuracy depends on how well extraction preserves row and column relationships. Verify the expected passage and page on both an ordinary policy PDF and a table-heavy PDF.

Provider bindings live in `backend/src/providers/ai.providers.ts`. To enable another provider, add its adapter and update the binding there. Keep the indexing workflow, retrieval, answer parsing, and citation checks shared. A different embedding model also needs compatible database constraints and a new index for existing PDFs.

## Test signup and private document access

1. Run the migrations and start both apps. Visit `/workspace` in a signed-out browser. Confirm it redirects to sign-in.
2. Create account A, upload a small PDF, ask a question, and confirm the citation matches the PDF. Refresh the page and confirm the PDF list reloads while the account stays signed in.
3. Open the avatar menu, update the display name, and reload to check that it persists. Try a wrong password and a duplicate signup to check the error states.
4. Let an access token age past 15 minutes, then refresh the document list. In DevTools, expect a 401 on the old token, one `/auth/refresh` request, and a successful retry. Repeat from two tabs to check refresh coordination.
5. Create account B in a separate browser profile. Its list should be empty. In Postman, sign in as B and call chat with B's bearer token and A's document ID. Expect `404 document_not_found`. A document request with no bearer token should return 401, even with a `userId` in the URL.
6. Log out in account A's browser. Confirm both tabs return to sign-in. A previously issued token from A's revoked session should return 401 when used again.
