import { authorizedRequest } from "@/features/auth/session.store";
import type { DocumentListEntry, DocumentReplacement, QueuedDocumentUpload } from "./document.types";

const maxPdfBytes = 10 * 1024 * 1024;

const documentsPath = "/api/v1/documents";

function isDocumentReplacement(data: unknown): data is DocumentReplacement {
  if (typeof data !== "object" || data === null) return false;
  const row = data as Record<string, unknown>;
  return typeof row.documentId === "string"
    && typeof row.filename === "string"
    && (row.status === "uploading" || row.status === "queued" || row.status === "processing" || row.status === "failed")
    && (row.error === null || typeof row.error === "string");
}

function isDocumentListEntry(data: unknown): data is DocumentListEntry {
  if (typeof data !== "object" || data === null) return false;
  const row = data as Record<string, unknown>;

  return typeof row.documentId === "string"
    && typeof row.filename === "string"
    && (row.status === "uploading" || row.status === "queued" || row.status === "processing"
      || row.status === "ready" || row.status === "failed" || row.status === "deleting")
    && (row.embeddingModel === null || typeof row.embeddingModel === "string")
    && (row.sizeBytes === null || typeof row.sizeBytes === "number")
    && (row.pageCount === null || typeof row.pageCount === "number")
    && (row.chunkCount === null || typeof row.chunkCount === "number")
    && (row.indexError === null || typeof row.indexError === "string")
    && typeof row.deletionScheduled === "boolean"
    && (row.replacesDocumentId === null || typeof row.replacesDocumentId === "string")
    && (row.replacement === null || isDocumentReplacement(row.replacement))
    && typeof row.createdAt === "string"
    && typeof row.updatedAt === "string";
}

function parseDocumentList(data: unknown): DocumentListEntry[] | undefined {
  if (typeof data !== "object" || data === null || !("documents" in data)) return;
  if (Array.isArray(data.documents) && data.documents.every(isDocumentListEntry)) return data.documents;
}

export function getDocuments(signal: AbortSignal): Promise<DocumentListEntry[]> {
  return authorizedRequest(documentsPath, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  }, parseDocumentList);
}

export function validatePdf(file: File | null): string | undefined {
  if (!file) return "Choose a PDF to upload.";
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return "Choose a PDF file.";
  if (file.size === 0) return "The PDF is empty.";
  if (file.size > maxPdfBytes) return "The PDF must be 10 MiB or smaller.";
}

function parseQueuedUpload(data: unknown): QueuedDocumentUpload | undefined {
  if (typeof data !== "object" || data === null) return;
  if (!("status" in data) || data.status !== "queued"
    || !("documentId" in data) || typeof data.documentId !== "string"
    || !("filename" in data) || typeof data.filename !== "string"
    || !("sizeBytes" in data) || typeof data.sizeBytes !== "number") return;

  const { documentId, filename, sizeBytes } = data;
  return { documentId, filename, sizeBytes };
}

export function uploadDocument(file: File): Promise<QueuedDocumentUpload> {
  return sendPdf(documentsPath, file);
}

export function replacePdf(documentId: string, file: File): Promise<QueuedDocumentUpload> {
  return sendPdf(`${documentsPath}/${encodeURIComponent(documentId)}/replace`, file);
}

function sendPdf(path: string, file: File): Promise<QueuedDocumentUpload> {
  const body = new FormData();
  body.append("file", file);
  return authorizedRequest(path, { method: "POST", body, signal: AbortSignal.timeout(180_000) }, parseQueuedUpload);
}

export function deletePdf(documentId: string): Promise<"deleted" | "deleting"> {
  return authorizedRequest(`${documentsPath}/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    signal: AbortSignal.timeout(75_000),
  }, (data) => {
    if (data === undefined) return "deleted";
    if (typeof data === "object" && data !== null && "status" in data && data.status === "deleting") return "deleting";
  });
}
