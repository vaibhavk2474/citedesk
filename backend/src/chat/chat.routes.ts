import { json, Router, type RequestHandler } from "express";
import { env } from "../config/env.js";
import { handleChatRequest } from "./chat.controller.js";

const receiveJson = json({ limit: "16kb" });

const receiveChatRequest: RequestHandler = (request, response, next) => {
  if (!request.is("application/json")) {
    response.status(415).json({
      code: "unsupported_media_type",
      error: "Send the chat request as application/json.",
    });
    return;
  }

  receiveJson(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (typeof error === "object" && "type" in error && error.type === "entity.too.large") {
      response.status(413).json({
        code: "chat_request_too_large",
        error: "The chat request must be 16 KiB or smaller.",
      });
      return;
    }

    response.status(400).json({
      code: "invalid_json",
      error: "The chat request body could not be read as JSON.",
    });
  });
};

const router = Router();
const ownerId = env.nodeEnv === "production" ? undefined : env.devDocumentOwnerId;

if (ownerId) {
  router.post("/", receiveChatRequest, handleChatRequest(ownerId));
} else {
  router.post("/", (_request, response) => {
    response.status(503).json({
      code: "chat_unavailable",
      error: "Chat requires a configured development owner and is disabled in production.",
    });
  });
}

export default router;
