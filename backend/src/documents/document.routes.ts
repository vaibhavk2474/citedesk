import { Router } from "express";
import { requireUser } from "../middleware/request-user.middleware.js";
import { deleteDocument, listDocuments, replaceDocument, uploadDocument } from "./document.controller.js";
import { parsePdfUpload, validateDocumentId, validatePdfUpload } from "./document.validation.js";

const router = Router();

router.get("/", requireUser, listDocuments);
router.delete("/:documentId", requireUser, validateDocumentId, deleteDocument);
router.post("/:documentId/replace", requireUser, validateDocumentId, parsePdfUpload, validatePdfUpload, replaceDocument);

router.post(
  "/",
  requireUser,
  parsePdfUpload,
  validatePdfUpload,
  uploadDocument,
);

export default router;
