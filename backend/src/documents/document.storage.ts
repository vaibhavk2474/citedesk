import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import { DocumentStorageError } from "./document.errors.js";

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

export async function getPrivateDocumentBucket({ requireUnversioned = false } = {}) {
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

  if (requireUnversioned && data.versioning_status && data.versioning_status !== "DISABLED") {
    throw new DocumentStorageError("storage_versioning_enabled", "This storage bucket retains versions. Permanent deletion needs an unversioned document bucket.");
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

export async function removePdf(storageKey: string): Promise<void> {
  const bucket = await getPrivateDocumentBucket({ requireUnversioned: true });
  const { error } = await bucket.remove([storageKey]);
  if (error && !("code" in error && error.code === "NoSuchKey")) {
    throw new DocumentStorageError("storage_delete_failed", "The PDF could not be removed from private storage.");
  }
}

export async function downloadPdf(storageKey: string): Promise<Uint8Array> {
  const bucket = await getPrivateDocumentBucket();
  const { data, error } = await bucket.download(storageKey);
  if (error || !data) {
    throw new DocumentStorageError("storage_download_failed", "The PDF could not be read from private storage.");
  }
  return new Uint8Array(await data.arrayBuffer());
}

export async function storedPdfExists(storageKey: string): Promise<boolean> {
  const bucket = await getPrivateDocumentBucket();
  const { data, error } = await bucket.exists(storageKey);
  if (!error) return data;

  // The SDK returns both false and an error for a missing key.
  const code = "code" in error ? error.code : undefined;
  const status = "status" in error ? error.status : undefined;
  if (code === "NoSuchKey" || (status === 404 && code === undefined)) return false;
  throw new DocumentStorageError("storage_unavailable", "Storage could not confirm whether the upload finished.");
}
