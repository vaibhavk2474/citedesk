import { authorizedRequest } from "@/features/auth/session.store";
import type { ChatCitation, ChatPassage, ChatRequest, ChatResponse } from "./chat.types";

const chatRequestTimeoutMs = 300_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isCitation(value: unknown): value is ChatCitation {
  return isRecord(value)
    && typeof value.chunkId === "string"
    && isPositiveInteger(value.pageNumber)
    && typeof value.quote === "string";
}

function isPassage(value: unknown): value is ChatPassage {
  return isRecord(value)
    && typeof value.chunkId === "string"
    && isPositiveInteger(value.pageNumber)
    && typeof value.chunkIndex === "number"
    && Number.isInteger(value.chunkIndex)
    && value.chunkIndex >= 0
    && typeof value.content === "string"
    && typeof value.distance === "number"
    && Number.isFinite(value.distance);
}

function parseChatResponse(data: unknown, documentId: string): ChatResponse | undefined {
  if (!isRecord(data)
    || typeof data.documentId !== "string"
    || data.documentId.toLowerCase() !== documentId.toLowerCase()
    || typeof data.embeddingModel !== "string"
    || !Array.isArray(data.passages)
    || !Array.isArray(data.citations)) return;

  const metadata = { documentId: data.documentId, embeddingModel: data.embeddingModel };
  if (data.status === "insufficient_evidence"
    && typeof data.message === "string"
    && (data.generationModel == null || typeof data.generationModel === "string")
    && data.passages.length === 0
    && data.citations.length === 0) {
    return {
      ...metadata,
      status: data.status,
      generationModel: data.generationModel ?? null,
      message: data.message,
      passages: [],
      citations: [],
    };
  }

  if (data.status === "answered"
    && typeof data.answer === "string"
    && typeof data.generationModel === "string"
    && data.passages.every(isPassage)
    && data.citations.length > 0
    && data.citations.every(isCitation)) {
    return {
      ...metadata,
      status: data.status,
      answer: data.answer,
      generationModel: data.generationModel,
      passages: data.passages,
      citations: data.citations,
    };
  }
}

export function askDocument(
  request: ChatRequest,
  signal: AbortSignal,
): Promise<ChatResponse> {
  return authorizedRequest(
    "/api/v1/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.any([signal, AbortSignal.timeout(chatRequestTimeoutMs)]),
    },
    (data) => parseChatResponse(data, request.documentId),
  );
}
