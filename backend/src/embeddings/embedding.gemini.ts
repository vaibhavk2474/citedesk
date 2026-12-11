import { env } from "../config/env.js";
import type { EmbeddingPurpose } from "./embedding.types.js";

export const geminiEmbeddingModel = "gemini-embedding-2";

export async function embedWithGemini(
  input: string[],
  dimensions: number,
  purpose: EmbeddingPurpose,
  signal?: AbortSignal,
): Promise<number[][]> {
  if (!env.geminiApiKey) throw new Error("Set GEMINI_API_KEY in backend/.env to generate Gemini embeddings.");

  const requests = input.map((text) => ({
    model: `models/${geminiEmbeddingModel}`,
    content: {
      parts: [{
        text: purpose === "query" ? `task: question answering | query: ${text}` : `title: none | text: ${text}`,
      }],
    },
    outputDimensionality: dimensions,
  }));

  const timeout = AbortSignal.timeout(30_000);
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiEmbeddingModel}:batchEmbedContents`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.geminiApiKey },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      body: JSON.stringify({ requests }),
    },
  );
  if (!response.ok) throw new Error(`Gemini embedding request failed (HTTP ${response.status}).`);
  const data = await response.json() as { embeddings?: { values?: number[] }[] };
  return Array.isArray(data?.embeddings) ? data.embeddings.map((item) => item?.values ?? []) : [];
}
