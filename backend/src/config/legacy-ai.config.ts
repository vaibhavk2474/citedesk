import "./env.js";

// Settings for retained adapters. The active provider composition does not import this file.
export const legacyAi = {
  openAiApiKey: process.env.OPENAI_API_KEY?.trim(),
  transformersCacheDir: process.env.TRANSFORMERS_CACHE_DIR?.trim(),
  transformersCustomApiKey: process.env.TRANSFORMERS_API_KEY?.trim(),
  transformersGenerationModel: process.env.TRANSFORMERS_GENERATION_MODEL?.trim() || "onnx-community/Qwen2.5-0.5B-Instruct",
  transformersGenerationMode: process.env.TRANSFORMERS_GENERATION_MODE?.trim() || "excerpts",
};
