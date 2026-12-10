import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";

type StorageErrorCode =
  | "storage_unavailable"
  | "storage_invalid_url"
  | "storage_invalid_key"
  | "storage_auth_failed"
  | "storage_bucket_missing"
  | "storage_bucket_public"
  | "storage_upload_failed";

export class DocumentStorageError extends Error {
  constructor(public readonly code: StorageErrorCode, message: string) {
    super(message);
  }
}

let storageClient: SupabaseClient["storage"] | undefined;

function getStorageClient() {
  if (storageClient) return storageClient;

  const { supabaseUrl, supabaseSecretKey } = env;
  if (!supabaseUrl || !supabaseSecretKey) {
    throw new DocumentStorageError("storage_unavailable", "Set SUPABASE_URL and SUPABASE_SECRET_KEY in backend/.env.");
  }

  const url = new URL(supabaseUrl);
  // if (
  //   url.pathname !== "/" || url.search || url.hash || url.username || url.password ||
  //   url.hostname.endsWith(".storage.supabase.co")
  // ) {
  //   throw new DocumentStorageError("storage_invalid_url", "Use the Supabase project URL in SUPABASE_URL, without a Storage or S3 path.");
  // }

  // if (!/^sb_secret_[a-zA-Z0-9_-]+$/.test(supabaseSecretKey) || /^sb_secret_[a-f0-9]{64}$/i.test(supabaseSecretKey)) {
  //   throw new DocumentStorageError("storage_invalid_key", "Use the secret API key from Supabase Project Settings > API Keys. S3 credentials use a different key.");
  // }

  storageClient = createClient(url.origin, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(30_000) }),
    },
  }).storage;
  return storageClient;
}

export async function getPrivateDocumentBucket() {
  const storage = getStorageClient();
  const { data, error } = await storage.getBucket(env.documentBucket);

  // console.error("Supabase Storage error:", storage, error, data);
  /* Testing likely to be removed in production. This is to verify that the Supabase Storage bucket is accessible and private.
  const { data, error } = await storage.from(process.env.SUPABASE_DOCUMENTS_BUCKET!).list("", { limit: 1 });
  console.log({ data, error });
  */
  if (error) {
    const apiStatus = "statusCode" in error ? error.statusCode : undefined;
    const httpStatus = "status" in error ? error.status : undefined;
    const status = Number(apiStatus ?? httpStatus);
    if (status === 401 || status === 403) {
      throw new DocumentStorageError("storage_auth_failed", "Supabase rejected the Storage credentials. Check the API secret key for this project.");
    }
    if (status === 404) {
      throw new DocumentStorageError("storage_bucket_missing", "Supabase could not find the configured document bucket.");
    }
    throw new DocumentStorageError("storage_unavailable", "Supabase could not read the document bucket settings.");
  }

  if (data?.public !== false) {
    throw new DocumentStorageError("storage_bucket_public", "The configured document bucket must be private.");
  }

  return storage.from(env.documentBucket);
}

export async function uploadPdf(
  bucket: Awaited<ReturnType<typeof getPrivateDocumentBucket>>,
  storageKey: string,
  bytes: Buffer,
): Promise<void> {
  const { error } = await bucket.upload(storageKey, bytes, {
    contentType: "application/pdf",
    upsert: false,
  });

  if (error) {
    throw new DocumentStorageError("storage_upload_failed", "The PDF could not be saved to private storage.");
  }
}
