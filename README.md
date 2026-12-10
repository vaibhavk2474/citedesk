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

Use Node.js 22 LTS and npm. Set `DATABASE_URL` in `backend/.env`, then run the following from the repository root:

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

## PostgreSQL connection

Set `DATABASE_URL` in `backend/.env` to the Supabase Session pooler URI. The backend uses `pg` with verified TLS. Startup requires the URL and runs `SELECT 1` on the shared pool before opening the HTTP port.

Download the CA certificate from your Supabase project's Database Settings and save it as `backend/supabase-ca.crt`. Add `sslrootcert=supabase-ca.crt` to the query string of `DATABASE_URL`. Both local npm and Compose use that relative path. Compose mounts the certificate read-only at `/app/supabase-ca.crt` and loads `backend/.env`. Keep `backend/.env` out of Git.

## Database migrations

With `backend/.env` configured and dependencies installed, run `npm run db:migrate` from `backend/`. It applies pending numbered SQL files from `backend/migrations/` and records them in `public.citedesk_migrations`. Use three-digit prefixes such as `001` for migration order. If a migration was already applied in the Supabase SQL Editor, check the existing schema before using the runner.
The first migration creates `public.users` with UUIDs, unique normalized emails, a password hash, and creation and update timestamps. Both timestamps default to the insert time. Future user updates will set `updated_at` explicitly. The table has Row Level Security enabled and is accessed through Express.

The second migration creates `public.documents`. It links each document to its owner and stores the original filename, a unique private storage key, and an ingestion status of `processing`, `ready`, or `failed`. RLS is enabled with no browser access policies. PostgreSQL prevents deleting a user while documents still reference that user, so the application can clean up stored files before removing the owner.

The third migration enables pgvector and creates `public.document_chunks`. Each chunk stores its document, PDF page number, position on that page, text, and a 1536-dimensional embedding for OpenAI's `text-embedding-3-small`. Row Level Security is enabled. Deleting a document row also deletes its chunks and embeddings.

For upload testing, run `npm run db:seed` against the development database after migrating. It creates `citedesk-dev@example.test` with a random password hash and prints the UUID. Repeating the seed keeps the same user ID. Seeding is disabled when `NODE_ENV=production`.

## Scope

This milestone covers service startup, the PostgreSQL connection, the users, documents, and document chunks migrations, and an HTTP smoke check. The health endpoint reports process availability. Document storage, authentication, ingestion, retrieval, and the frontend are later milestones.
