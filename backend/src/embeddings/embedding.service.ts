import { env } from "../config/env.js";
import { embedWithGemini, geminiEmbeddingModel, type EmbeddingPurpose } from "./embedding.gemini.js";
import { embedWithOpenAi, openAiEmbeddingModel } from "./embedding.openai.js";
import { embedWithTransformers, transformersEmbeddingModel } from "./embedding.transformers.js";

export { EmbeddingCreditsError } from "./embedding.openai.js";

type EmbeddingAdapter = {
  model: string;
  dimensions: number;
  batchSize: number;
  requiredKey: "OPENAI_API_KEY" | "GEMINI_API_KEY" | "TRANSFORMERS_API_KEY" | null;
  embed: (input: string[], dimensions: number, purpose: EmbeddingPurpose) => Promise<number[][]>;
};

const adapters = {
  openai: { model: openAiEmbeddingModel, dimensions: 1536, batchSize: 32, requiredKey: "OPENAI_API_KEY", embed: embedWithOpenAi },
  gemini: { model: geminiEmbeddingModel, dimensions: 1536, batchSize: 32, requiredKey: "GEMINI_API_KEY", embed: embedWithGemini },
  transformers: { model: transformersEmbeddingModel, dimensions: 384, batchSize: 8, requiredKey: "TRANSFORMERS_API_KEY", embed: embedWithTransformers },
} as const satisfies Record<typeof env.embeddingProvider, EmbeddingAdapter>;

export type EmbeddingModel = (typeof adapters)[keyof typeof adapters]["model"];

export function getConfiguredEmbedding() {
  return adapters[env.embeddingProvider];
}

export function getMissingEmbeddingKey(adapter: EmbeddingAdapter) {
  if (adapter.requiredKey === "OPENAI_API_KEY" && !env.openAiApiKey) return adapter.requiredKey;
  if (adapter.requiredKey === "GEMINI_API_KEY" && !env.geminiApiKey) return adapter.requiredKey;
  if (adapter.requiredKey === "TRANSFORMERS_API_KEY" && !env.transformersCustomApiKey) return adapter.requiredKey;
  return undefined;
}

// Use the document's stored model for query embeddings. The configured provider applies to new uploads.
export async function embedTexts(
  texts: readonly string[],
  { model, purpose = "document" }: { model?: EmbeddingModel; purpose?: EmbeddingPurpose } = {},
): Promise<number[][]> {
  if (texts.length === 0) return [];
  if (texts.some((text) => !text.trim())) throw new Error("Embedding inputs must contain text.");

  const adapter: EmbeddingAdapter | undefined = model
    ? Object.values(adapters).find((candidate) => candidate.model === model)
    : getConfiguredEmbedding();
  if (!adapter) throw new Error("The requested embedding model is unsupported.");

  const missingKey = getMissingEmbeddingKey(adapter);
  if (missingKey) throw new Error(`Set ${missingKey} in backend/.env to generate embeddings.`);

  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += adapter.batchSize) {
    const input = texts.slice(start, start + adapter.batchSize);
    const batch = await adapter.embed(input, adapter.dimensions, purpose);
    if (batch.length !== input.length) throw new Error("The embedding provider returned an unexpected number of vectors.");

    for (const vector of batch) {
      if (!Array.isArray(vector) || vector.length !== adapter.dimensions || !vector.every(Number.isFinite)) {
        throw new Error("The embedding provider returned an invalid vector.");
      }
      vectors.push(vector);
    }
  }
  return vectors;
}
