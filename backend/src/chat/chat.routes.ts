import { Router } from "express";
import { requireUser } from "../middleware/request-user.middleware.js";
import { handleChatRequest } from "./chat.controller.js";
import { parseChatRequest, validateChatRequest } from "./chat.validation.js";

const router = Router();

router.post(
  "/",
  requireUser,
  parseChatRequest,
  validateChatRequest,
  handleChatRequest,
);

export default router;
