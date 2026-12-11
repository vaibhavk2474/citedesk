import { env } from "../config/env.js";
import { GeminiGenerationError } from "./generation.errors.js";
import { answerLimits } from "./generation.prompt.js";

export async function generateWithGemini(instructions: string, input: string): Promise<string> {
  if (!env.geminiApiKey) throw new GeminiGenerationError("configuration");

  const signal = AbortSignal.timeout(env.geminiGenerationTimeoutMs);
  try {
    return await requestGeminiAnswer(env.geminiApiKey, instructions, input, signal);
  } catch (cause) {
    if (cause instanceof GeminiGenerationError) throw cause;
    throw new GeminiGenerationError(signal.aborted ? "timeout" : "request", undefined, { cause });
  }
}

async function requestGeminiAnswer(
  apiKey: string,
  instructions: string,
  input: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiGenerationModel}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts: [{ text: input }] }],
        generationConfig: {
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            required: ["status", "paragraphs"],
            properties: {
              status: { type: "string", enum: ["answered", "insufficient_evidence"] },
              paragraphs: {
                type: "array",
                maxItems: answerLimits.paragraphs,
                items: {
                  type: "object",
                  required: ["text", "excerpts"],
                  properties: {
                    text: { type: "string" },
                    excerpts: {
                      type: "array",
                      minItems: 1,
                      maxItems: answerLimits.excerptsPerParagraph,
                      items: {
                        type: "object",
                        required: ["source", "quote"],
                        properties: {
                          source: { type: "integer", minimum: 1 },
                          quote: { type: "string" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    },
  );
  if (!response.ok) throw new GeminiGenerationError("http", response.status);

  const data = await response.json() as {
    candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const candidate = data?.candidates?.[0];
  if (!candidate || candidate.finishReason !== "STOP") return "";
  return candidate.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? "").join("") ?? "";
}
