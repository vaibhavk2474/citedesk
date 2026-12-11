import OpenAI from "openai";
import { legacyAi } from "../config/legacy-ai.config.js";

export const openAiEmbeddingModel = "text-embedding-3-small";

const client = legacyAi.openAiApiKey
  ? new OpenAI({ apiKey: legacyAi.openAiApiKey, timeout: 30_000, maxRetries: 2 })
  : undefined;

export class EmbeddingCreditsError extends Error {
  constructor() {
    super("The OpenAI API credit balance is exhausted.");
  }
}

export async function embedWithOpenAi(input: string[], dimensions: number): Promise<number[][]> {
  if (!client) throw new Error("Set OPENAI_API_KEY in backend/.env to generate OpenAI embeddings.");

  const response = await client.embeddings.create({
    model: openAiEmbeddingModel,
    input,
    dimensions,
    encoding_format: "float",
  }).catch((error: unknown) => {
    if (error instanceof OpenAI.APIError && error.code === "credit_balance_exhausted") {
      throw new EmbeddingCreditsError();
    }
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    throw new Error(status
      ? `OpenAI embedding request failed (HTTP ${status}).`
      : "OpenAI embedding request failed.");
  });

  if (!Array.isArray(response.data) || response.data.length !== input.length) {
    throw new Error("OpenAI returned an unexpected number of embeddings.");
  }
  return [...response.data].sort((left, right) => left.index - right.index).map((item, index) => {
    if (item.index !== index) throw new Error("OpenAI returned an invalid embedding index.");
    return item.embedding;
  });
}
