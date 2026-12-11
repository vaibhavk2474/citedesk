import { answerDocumentQuestion } from "./chat.service.js";
import type { ChatRequestHandler } from "./chat.validation.js";

export const handleChatRequest: ChatRequestHandler = async (_request, response) => {
  const { userId, chatQuestion } = response.locals;
  const result = await answerDocumentQuestion(userId, chatQuestion);

  response.status(200).json(result);
};
