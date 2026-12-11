import { sampleDocumentIds } from "@/features/documents/document.samples";
import type { ChatPassage, ChatRequest, ChatResponse, ChatTurn } from "./chat.types";

const embeddingModel = "Xenova/all-MiniLM-L6-v2";
const generationModel = "onnx-community/Qwen2.5-0.5B-Instruct";

type SampleAnswer = {
  question: string;
  matches: RegExp;
  passages: ChatPassage[];
};

const sampleAnswers: Record<string, SampleAnswer> = {
  [sampleDocumentIds.handbook]: {
    question: "How much notice do I need to give when resigning, and who should receive it?",
    matches: /\b(resign(?:ing|ation)?|notice)\b/i,
    passages: [
      {
        chunkId: "ff300000-0000-4000-8000-000000000001",
        pageNumber: 2,
        chunkIndex: 0,
        content: "Employees must give at least 30 calendar days of written notice when resigning.",
        distance: 0.24,
      },
      {
        chunkId: "ff300000-0000-4000-8000-000000000002",
        pageNumber: 3,
        chunkIndex: 0,
        content: "Send your written resignation notice to your direct manager.",
        distance: 0.36,
      },
    ],
  },
  [sampleDocumentIds.shipping]: {
    question: "What is the standard delivery time and cost?",
    matches: /\bstandard\b/i,
    passages: [
      {
        chunkId: "ff300000-0000-4000-8000-000000000003",
        pageNumber: 1,
        chunkIndex: 0,
        content: "Standard delivery takes five business days and costs USD 12.",
        distance: 0.19,
      },
    ],
  },
};

export function getSampleChatResponse({ documentId, question }: ChatRequest): ChatResponse {
  const sample = sampleAnswers[documentId];
  if (!sample?.matches.test(question)) {
    return {
      documentId,
      embeddingModel,
      status: "insufficient_evidence",
      message: "I couldn't find enough evidence in the selected document to answer this question.",
      passages: [],
      citations: [],
    };
  }

  const citations = sample.passages.map(({ chunkId, pageNumber, content }) => ({
    chunkId,
    pageNumber,
    quote: content,
  }));

  return {
    documentId,
    embeddingModel,
    generationModel,
    status: "answered",
    passages: sample.passages,
    answer: citations.map(({ quote, pageNumber }) => `“${quote}” (p. ${pageNumber})`).join("\n\n"),
    citations,
  };
}

export const sampleConversations: Record<string, ChatTurn[]> = Object.fromEntries(
  Object.entries(sampleAnswers).map(([documentId, { question }]) => {
    const request = { documentId, question };
    return [documentId, [{ id: 1, request, response: getSampleChatResponse(request) }]];
  }),
);
