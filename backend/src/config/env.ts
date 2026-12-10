import { config } from "dotenv";

const { error } = config({ quiet: true }) as { error?: NodeJS.ErrnoException };
if (error && error.code !== "ENOENT") {
  throw new Error("Unable to read the backend .env file.");
}

const port = Number(process.env.PORT ?? "5000");
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Set it in backend/.env or the process environment.");
}

const url = URL.parse(databaseUrl);
if (!url || (url.protocol !== "postgresql:" && url.protocol !== "postgres:") || !url.hostname) {
  throw new Error("DATABASE_URL must be a valid PostgreSQL URI.");
}

export const env = { port, databaseUrl, nodeEnv: process.env.NODE_ENV };
