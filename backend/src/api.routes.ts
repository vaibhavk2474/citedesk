import { Router } from "express";
import authRoutes from "./auth/auth.routes.js";
import chatRoutes from "./chat/chat.routes.js";
import documentRoutes from "./documents/document.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/documents", documentRoutes);
router.use("/chat", chatRoutes);

export default router;
