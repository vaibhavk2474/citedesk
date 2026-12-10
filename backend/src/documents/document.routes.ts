import { Router } from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { uploadDocument } from "./document.controller.js";

const maxFileSize = 10 * 1024 * 1024;
const receiveFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 1, fields: 0 },
}).single("file");

const router = Router();

router.post("/", (request, response, next) => {
  if (env.nodeEnv === "production") {
    response.status(503).json({
      code: "upload_unavailable",
      error: "Document upload requires authentication in production.",
    });
    return;
  }

  if (!request.is("multipart/form-data")) {
    response.status(415).json({ error: "Send the PDF as multipart/form-data." });
    return;
  }

  receiveFile(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        response.status(413).json({ error: "The PDF must be 10 MiB or smaller." });
        return;
      }

      response.status(400).json({ error: "Send only one PDF in the file field." });
      return;
    }

    response.status(400).json({ error: "The multipart upload could not be read." });
  });
}, uploadDocument);

export default router;
