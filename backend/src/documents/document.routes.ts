import { Router } from "express";
import { requireUser } from "../middleware/request-user.middleware.js";
import { listDocuments, uploadDocument } from "./document.controller.js";
import { parsePdfUpload, validatePdfUpload } from "./document.validation.js";

const router = Router();

router.get("/", requireUser, listDocuments);

router.post(
  "/",
  requireUser,
  parsePdfUpload,
  validatePdfUpload,
  uploadDocument,
);

export default router;
