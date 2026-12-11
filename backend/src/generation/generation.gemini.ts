import { env } from "../config/env.js";

export const geminiGenerationModel = "gemini-3.1-flash-lite";

export async function generateWithGemini(instructions: string, input: string): Promise<string> {
  if (!env.geminiApiKey) throw new Error("Set GEMINI_API_KEY to generate answers with Gemini.");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiGenerationModel}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.geminiApiKey },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts: [{ text: input }] }],
        generationConfig: {
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            required: ["excerpts"],
            properties: {
              excerpts: {
                type: "array",
                maxItems: 3,
                items: {
                  type: "object",
                  required: ["source", "quote"],
                  properties: {
                    source: { type: "integer" },
                    quote: { type: "string" },
                  },
                },
              },
            },
          },
        },
      }),
    },
  );
  if (!response.ok) throw new Error(`Gemini generation failed (HTTP ${response.status}).`);

  const data = await response.json() as {
    candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const candidate = data?.candidates?.[0];
  if (!candidate || candidate.finishReason !== "STOP") return "";
  return candidate.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? "").join("") ?? "";
}
