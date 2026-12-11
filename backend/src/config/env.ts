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

const supabaseUrl = process.env.SUPABASE_URL?.trim();
if (supabaseUrl && URL.parse(supabaseUrl)?.protocol !== "https:") {
  throw new Error("SUPABASE_URL must be a valid HTTPS project URL.");
}

const embeddingProvider = process.env.EMBEDDING_PROVIDER?.trim().toLowerCase() || "openai";
if (embeddingProvider !== "openai" && embeddingProvider !== "gemini" && embeddingProvider !== "transformers") {
  throw new Error("EMBEDDING_PROVIDER must be openai, gemini, or transformers.");
}

const generationProvider = process.env.GENERATION_PROVIDER?.trim().toLowerCase() || "transformers";
if (generationProvider !== "transformers" && generationProvider !== "gemini") {
  throw new Error("GENERATION_PROVIDER must be transformers or gemini.");
}

const localFrontendOrigins = "http://localhost:3000,http://localhost:3100,http://127.0.0.1:3000,http://127.0.0.1:3100";
const frontendOrigins = new Set(
  (process.env.FRONTEND_ORIGINS ?? (process.env.NODE_ENV === "production" ? "" : localFrontendOrigins))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
for (const origin of frontendOrigins) {
  const parsed = URL.parse(origin);
  if (!parsed || !["http:", "https:"].includes(parsed.protocol) || parsed.origin !== origin) {
    throw new Error("FRONTEND_ORIGINS must contain comma-separated HTTP or HTTPS origins without trailing slashes.");
  }
}

export const env = {
  port,
  databaseUrl,
  nodeEnv: process.env.NODE_ENV,
  frontendOrigins,
  supabaseUrl,
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY?.trim(),
  documentBucket: process.env.SUPABASE_DOCUMENTS_BUCKET?.trim() || "documents",
  embeddingProvider,
  generationProvider,
  openAiApiKey: process.env.OPENAI_API_KEY?.trim(),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim(),
  transformersCacheDir: process.env.TRANSFORMERS_CACHE_DIR?.trim(),
  transformersCustomApiKey: process.env.TRANSFORMERS_API_KEY?.trim(),
} as const;
