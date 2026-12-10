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

## Scope

This milestone covers service startup, the PostgreSQL connection, local development, and an HTTP smoke check. The health endpoint reports process availability. Document storage, authentication, ingestion, retrieval, and the frontend are later milestones.
