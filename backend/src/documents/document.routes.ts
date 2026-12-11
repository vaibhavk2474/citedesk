import { Router } from "express";
import { resolveRequestUser } from "../middleware/request-user.middleware.js";
import { listDocuments, uploadDocument } from "./document.controller.js";
import { parsePdfUpload, validatePdfUpload } from "./document.validation.js";

const router = Router();

router.get("/", resolveRequestUser, listDocuments);

router.post(
  "/",
  resolveRequestUser,
  parsePdfUpload,
  validatePdfUpload,
  uploadDocument,
);

export default router;
