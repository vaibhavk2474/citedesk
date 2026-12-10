import { Router } from "express";
import documentRoutes from "./documents/document.routes.js";

const router = Router();

router.use("/documents", documentRoutes);

export default router;
