import { Router } from "express";
import chatRoutes from "./chat/chat.routes.js";
import documentRoutes from "./documents/document.routes.js";

const router = Router();

router.use("/documents", documentRoutes);
router.use("/chat", chatRoutes);

export default router;
