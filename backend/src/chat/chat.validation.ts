import { json } from "express";
import { AppError } from "../errors/app.error.js";
import type { UserRequestHandler } from "../middleware/request-user.middleware.js";
import { isUuid } from "../validation/uuid.validation.js";
import type { DocumentQuestion } from "./chat.service.js";

const receiveJson = json({ limit: "16kb" });
const maxQuestionLength = 2_000;

export type ChatRequestHandler = UserRequestHandler<{ chatQuestion: DocumentQuestion }>;

export const parseChatRequest: UserRequestHandler = (request, response, next) => {
  if (!request.is("application/json")) {
    throw new AppError(415, "Send the chat request as application/json.", "unsupported_media_type");
  }

  receiveJson(request, response, (error: unknown) => {
    if (!error) {
      next();
    } else if (typeof error === "object" && "type" in error && error.type === "entity.too.large") {
      next(new AppError(413, "The chat request must be 16 KiB or smaller.", "chat_request_too_large"));
    } else {
      next(new AppError(400, "The chat request body could not be read as JSON.", "invalid_json"));
    }
  });
};

export const validateChatRequest: ChatRequestHandler = (request, response, next) => {
  const body = request.body as { documentId?: unknown; question?: unknown } | undefined;
  const documentId = typeof body?.documentId === "string" ? body.documentId.trim() : undefined;
  if (!isUuid(documentId)) {
    throw new AppError(400, "Send a valid documentId UUID.", "invalid_document_id");
  }

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question || question.length > maxQuestionLength) {
    throw new AppError(400, "Send a question between 1 and 2,000 characters.", "invalid_question");
  }

  response.locals.chatQuestion = { documentId, question };
  next();
};
