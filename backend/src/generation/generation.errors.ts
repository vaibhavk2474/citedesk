import { env } from "../config/env.js";
import { AppError } from "../errors/app.error.js";

export class GeminiGenerationError extends Error {
  constructor(
    public readonly reason: "configuration" | "timeout" | "http" | "request",
    public readonly upstreamStatus?: number,
    options?: ErrorOptions,
  ) {
    super(`Gemini generation failed (${reason}).`, options);
    this.name = "GeminiGenerationError";
  }
}

export function answerGenerationError(cause: unknown): AppError {
  const geminiError = cause instanceof GeminiGenerationError ? cause : undefined;
  const options = {
    cause,
    logContext: {
      provider: env.generationProvider,
      reason: geminiError?.reason ?? "runtime",
      upstreamStatus: geminiError?.upstreamStatus,
    },
  };
  if (geminiError?.reason === "timeout") {
    return new AppError(504, "The answer took too long to generate. Try again.", "answer_generation_timeout", options);
  }
  return new AppError(503, "The answer could not be generated.", "answer_generation_failed", options);
}
