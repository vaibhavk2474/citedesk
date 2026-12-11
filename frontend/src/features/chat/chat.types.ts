export type ChatRequest = {
  documentId: string;
  question: string;
};

export type ChatCitation = {
  chunkId: string;
  pageNumber: number;
  quote: string;
};

export type ChatPassage = {
  chunkId: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  distance: number;
};

type ChatResponseMetadata = {
  documentId: string;
  embeddingModel: string;
};

export type ChatResponse = ChatResponseMetadata & (
  | {
    status: "answered";
    generationModel: string;
    answer: string;
    passages: ChatPassage[];
    citations: ChatCitation[];
  }
  | {
    status: "insufficient_evidence";
    message: string;
    passages: [];
    citations: [];
  }
);

export type ChatTurn = {
  id: number;
  request: ChatRequest;
  response: ChatResponse;
};
