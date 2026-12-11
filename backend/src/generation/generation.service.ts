import type { DocumentPassage } from "../documents/document.repository.js";
import { generateAnswer } from "../providers/ai.providers.js";
import { answerInstructions, answerLimits, buildAnswerInput } from "./generation.prompt.js";

type Citation = { chunkId: string; pageNumber: number; quote: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function generateCitedAnswer(question: string, passages: readonly DocumentPassage[]) {
  const { input, sources } = buildAnswerInput(question, passages);
  const { output, model: generationModel } = await generateAnswer(answerInstructions, input);
  return { generationModel, answer: verifyAnswer(output, passages, sources) };
}

function verifyAnswer(
  output: string,
  passages: readonly DocumentPassage[],
  sources: ReturnType<typeof buildAnswerInput>["sources"],
) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const verifyExcerpts = (excerpts: unknown): Citation[] | null => {
    if (!Array.isArray(excerpts) || excerpts.length === 0 || excerpts.length > answerLimits.excerptsPerParagraph) return null;

    const citations: Citation[] = [];
    for (const excerpt of excerpts as unknown[]) {
      if (!isRecord(excerpt) || typeof excerpt.source !== "number"
        || !Number.isInteger(excerpt.source) || typeof excerpt.quote !== "string") return null;

      const index = excerpt.source - 1;
      const quote = excerpt.quote.replace(/\s+/g, " ").trim();
      if (!quote || quote.length > answerLimits.quoteLength || !sources[index]?.text.includes(quote)) return null;

      const { chunkId, pageNumber } = passages[index];
      citations.push({ chunkId, pageNumber, quote });
    }
    return citations;
  };

  if (parsed.status !== "answered" || !Array.isArray(parsed.paragraphs)
    || parsed.paragraphs.length === 0 || parsed.paragraphs.length > answerLimits.paragraphs) {
    return null;
  }

  const paragraphs: string[] = [];
  const citations: Citation[] = [];
  for (const paragraph of parsed.paragraphs as unknown[]) {
    if (!isRecord(paragraph) || typeof paragraph.text !== "string") return null;
    const text = paragraph.text.trim();
    if (!text || text.length > answerLimits.paragraphLength) return null;
    const verified = verifyExcerpts(paragraph.excerpts);
    if (!verified) return null;
    paragraphs.push(text);
    citations.push(...verified);
  }

  return {
    answer: paragraphs.join("\n\n"),
    citations: deduplicateCitations(citations),
  };
}

function deduplicateCitations(citations: Citation[]): Citation[] {
  return citations.filter((citation, index) => citations.findIndex(
    ({ pageNumber, quote }) => pageNumber === citation.pageNumber && quote === citation.quote,
  ) === index);
}
