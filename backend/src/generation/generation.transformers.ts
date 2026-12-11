import { legacyAi } from "../config/legacy-ai.config.js";

let modelPromise: ReturnType<typeof loadModel> | undefined;

async function loadModel() {
  if (!legacyAi.transformersCustomApiKey) throw new Error("Set TRANSFORMERS_API_KEY to generate local answers.");

  const { pipeline, env: transformersEnv } = await import("@huggingface/transformers");
  if (legacyAi.transformersCacheDir) transformersEnv.cacheDir = legacyAi.transformersCacheDir;
  return pipeline("text-generation", legacyAi.transformersGenerationModel, {
    device: "cpu",
    dtype: "q4",
    session_options: {
      graphOptimizationLevel: "basic",
      enableCpuMemArena: false,
      enableMemPattern: false,
      intraOpNumThreads: 2,
    },
  });
}

export async function generateWithTransformers(instructions: string, input: string): Promise<string> {
  modelPromise ??= loadModel().catch((error: unknown) => {
    modelPromise = undefined;
    throw error;
  });
  const generator = await modelPromise;
  const prompt = generator.tokenizer.apply_chat_template([
    { role: "system", content: instructions },
    { role: "user", content: input },
  ], { tokenize: false, add_generation_prompt: true });
  const [result] = await generator(prompt, {
    add_special_tokens: false,
    do_sample: false,
    max_new_tokens: legacyAi.transformersGenerationMode === "synthesis" ? 768 : 384,
    return_full_text: false,
  });
  return result.generated_text;
}
