import { env } from "../config/env.js";
import { embedWithGemini, geminiEmbeddingModel } from "../embeddings/embedding.gemini.js";
import { generateWithGemini } from "../generation/generation.gemini.js";

// Select the live adapters here. Indexing and chat consume their shared inputs and outputs.
export const embeddingAdapter = {
  provider: "gemini",
  model: geminiEmbeddingModel,
  dimensions: 1536,
  batchSize: 32,
  requiredKey: "GEMINI_API_KEY",
  key: env.geminiApiKey,
  embed: embedWithGemini,
};

export const generateAnswer = generateWithGemini;
