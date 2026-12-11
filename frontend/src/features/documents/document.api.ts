import { requestJson } from "@/lib/api/api-client";
import type { DocumentListEntry, ReadyDocumentUpload } from "./document.types";

const maxPdfBytes = 10 * 1024 * 1024;

function documentsPath(userId: string) {
  return `/api/v1/documents?${new URLSearchParams({ userId })}`;
}

function isDocumentListEntry(data: unknown): data is DocumentListEntry {
  if (typeof data !== "object" || data === null) return false;
  const row = data as Record<string, unknown>;

  return typeof row.documentId === "string"
    && typeof row.filename === "string"
    && (row.status === "ready" || row.status === "processing" || row.status === "failed")
    && (row.embeddingModel === null || typeof row.embeddingModel === "string")
    && typeof row.createdAt === "string"
    && typeof row.updatedAt === "string";
}

function parseDocumentList(data: unknown): DocumentListEntry[] | undefined {
  if (typeof data !== "object" || data === null || !("documents" in data)) return;
  if (Array.isArray(data.documents) && data.documents.every(isDocumentListEntry)) return data.documents;
}

export function getDocuments(userId: string, signal: AbortSignal): Promise<DocumentListEntry[]> {
  return requestJson(documentsPath(userId), {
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

function parseReadyUpload(data: unknown): ReadyDocumentUpload | undefined {
  if (typeof data !== "object" || data === null) return;
  if (!("status" in data) || data.status !== "ready"
    || !("documentId" in data) || typeof data.documentId !== "string"
    || !("filename" in data) || typeof data.filename !== "string"
    || !("sizeBytes" in data) || typeof data.sizeBytes !== "number"
    || !("pageCount" in data) || typeof data.pageCount !== "number"
    || !("chunkCount" in data) || typeof data.chunkCount !== "number"
    || !("embeddingModel" in data) || typeof data.embeddingModel !== "string") return;

  const { documentId, filename, sizeBytes, pageCount, chunkCount, embeddingModel } = data;
  return { documentId, filename, sizeBytes, pageCount, chunkCount, embeddingModel };
}

export function uploadDocument(userId: string, file: File): Promise<ReadyDocumentUpload> {
  const body = new FormData();
  body.append("file", file);
  return requestJson(documentsPath(userId), { method: "POST", body, signal: AbortSignal.timeout(180_000) }, parseReadyUpload);
}
