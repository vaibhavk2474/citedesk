import { env } from "../config/env.js";

export const transformersEmbeddingModel = "Xenova/all-MiniLM-L6-v2";

const modelRevision = "751bff37182d3f1213fa05d7196b954e230abad9";
const maxInputTokens = 256;
let modelPromise: ReturnType<typeof loadModel> | undefined;

async function loadModel() {
  if (!env.transformersCustomApiKey) throw new Error("Set TRANSFORMERS_API_KEY in backend/.env to generate transformers embeddings.");

  const { pipeline, env: transformersEnv } = await import("@huggingface/transformers");
  if (env.transformersCacheDir) transformersEnv.cacheDir = env.transformersCacheDir;

  return pipeline("feature-extraction", transformersEmbeddingModel, {
    revision: modelRevision,
    device: "cpu",
    dtype: "q8",
  });
}

function getModel() {
  modelPromise ??= loadModel().catch((error: unknown) => {
    modelPromise = undefined;
    throw error;
  });
  return modelPromise;
}

export async function getTransformersInputCheck() {
  const { tokenizer } = await getModel();
  return (text: string) => tokenizer.encode(text, { add_special_tokens: true }).length <= maxInputTokens;
}

export async function embedWithTransformers(input: string[]): Promise<number[][]> {
  const model = await getModel();
  const fitsModel = await getTransformersInputCheck();
  if (input.some((text) => !fitsModel(text))) {
    throw new Error("A text input exceeds the local embedding model token limit.");
  }

  const vectors = await model(input, { pooling: "mean", normalize: true });
  return vectors.tolist() as number[][];
}
