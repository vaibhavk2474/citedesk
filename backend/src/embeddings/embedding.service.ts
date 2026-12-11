import { embeddingAdapter } from "../providers/ai.providers.js";
import type { EmbeddingPurpose, EmbeddingSelection } from "./embedding.types.js";

export class UnsupportedEmbeddingError extends Error {
  constructor() {
    super("The stored embedding provider and model are not active.");
    this.name = "UnsupportedEmbeddingError";
  }
}

export function getConfiguredEmbedding(): EmbeddingSelection {
  return { provider: embeddingAdapter.provider, model: embeddingAdapter.model };
}

export function getMissingEmbeddingKey() {
  return embeddingAdapter.key ? undefined : embeddingAdapter.requiredKey;
}

export async function embedTexts(
  texts: readonly string[],
  { provider, model }: EmbeddingSelection,
  purpose: EmbeddingPurpose = "document",
  signal?: AbortSignal,
): Promise<number[][]> {
  if (provider !== embeddingAdapter.provider || model !== embeddingAdapter.model) {
    throw new UnsupportedEmbeddingError();
  }
  if (texts.some((text) => !text.trim())) throw new Error("Embedding inputs must contain text.");

  const missingKey = getMissingEmbeddingKey();
  if (missingKey) throw new Error(`Set ${missingKey} in backend/.env to generate embeddings.`);

  const vectors: number[][] = [];
  const { batchSize, dimensions } = embeddingAdapter;
  for (let start = 0; start < texts.length; start += batchSize) {
    signal?.throwIfAborted();
    const input = texts.slice(start, start + batchSize);
    const batch = await embeddingAdapter.embed(input, dimensions, purpose, signal);
    if (batch.length !== input.length) throw new Error("The embedding provider returned an unexpected number of vectors.");

    for (const vector of batch) {
      if (!Array.isArray(vector) || vector.length !== dimensions || !vector.every(Number.isFinite)) {
        throw new Error("The embedding provider returned an invalid vector.");
      }
      vectors.push(vector);
    }
  }
  return vectors;
}
