import multer from "multer";
import { AppError } from "../errors/app.error.js";
import type { UserRequestHandler } from "../middleware/request-user.middleware.js";
import { isUuid } from "../validation/uuid.validation.js";

const maxFileSize = 10 * 1024 * 1024;
const pdfHeader = Buffer.from("%PDF-");
const receiveFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 1, fields: 0 },
}).single("file");

export type PdfUploadHandler = UserRequestHandler<{ pdfFile: Express.Multer.File }>;
export type DocumentIdHandler = UserRequestHandler<{ documentId: string }>;
export type ReplacementUploadHandler = UserRequestHandler<{ documentId: string; pdfFile: Express.Multer.File }>;

export const validateDocumentId: DocumentIdHandler = (request, response, next) => {
  const { documentId } = request.params;
  if (!isUuid(documentId)) {
    throw new AppError(400, "Send a valid documentId UUID.", "invalid_document_id");
  }
  response.locals.documentId = documentId;
  next();
};

export const parsePdfUpload: UserRequestHandler = (request, response, next) => {
  if (!request.is("multipart/form-data")) {
    throw new AppError(415, "Send the PDF as multipart/form-data.");
  }

  receiveFile(request, response, (error: unknown) => {
    if (!error) {
      next();
    } else if (error instanceof multer.MulterError) {
      next(error.code === "LIMIT_FILE_SIZE"
        ? new AppError(413, "The PDF must be 10 MiB or smaller.")
        : new AppError(400, "Send only one PDF in the file field."));
    } else {
      next(new AppError(400, "The multipart upload could not be read."));
    }
  });
};

export const validatePdfUpload: PdfUploadHandler = (request, response, next) => {
  const file = request.file;
  if (!file || !file.originalname.trim()) {
    throw new AppError(400, "Attach one PDF in the file field.");
  }
  if (!file.buffer.subarray(0, pdfHeader.length).equals(pdfHeader)) {
    throw new AppError(415, "The uploaded file must be a PDF.");
  }

  response.locals.pdfFile = file;
  next();
};
