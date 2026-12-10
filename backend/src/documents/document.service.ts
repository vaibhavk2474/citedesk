import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { getDocument, PasswordException, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import { indexDocument } from "./document.indexer.js";
import { createProcessingDocument, markDocumentFailed } from "./document.repository.js";
import { getPrivateDocumentBucket, uploadPdf } from "./document.storage.js";

const require = createRequire(import.meta.url);
const pdfjsDirectory = dirname(require.resolve("pdfjs-dist/package.json"));

export class PdfExtractionError extends Error {
  constructor(
    public readonly code: "invalid_pdf" | "password_protected" | "no_text",
    message: string,
  ) {
    super(message);
  }
}

export async function extractPdfPages(bytes: Uint8Array) {
  const loadingTask = getDocument({
    data: new Uint8Array(bytes),
    stopAtErrors: true,
    verbosity: VerbosityLevel.ERRORS,
    cMapUrl: `${pdfjsDirectory}/cmaps/`,
    standardFontDataUrl: `${pdfjsDirectory}/standard_fonts/`,
    wasmUrl: `${pdfjsDirectory}/wasm/`,
  });
  const pages: { pageNumber: number; text: string }[] = [];

  try {
    const document = await loadingTask.promise;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const { items } = await page.getTextContent();
      const text = items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
        .join("")
        .trim();

      pages.push({ pageNumber, text });
      page.cleanup();
    }
  } catch (error) {
    if (error instanceof PasswordException) {
      throw new PdfExtractionError("password_protected", "Upload a PDF that can be opened without a password.");
    }

    throw new PdfExtractionError("invalid_pdf", "The PDF could not be read. Check that the file opens correctly.");
  } finally {
    await loadingTask.destroy();
  }

  if (!pages.some((page) => page.text.length > 0)) {
    throw new PdfExtractionError("no_text", "No selectable text was found. Upload a text-based PDF.");
  }

  return pages;
}

export async function saveDocumentUpload(ownerId: string, filename: string, bytes: Buffer) {
  const pages = await extractPdfPages(bytes);
  const bucket = await getPrivateDocumentBucket();
  const documentId = randomUUID();
  const storageKey = `${ownerId}/${documentId}.pdf`;

  await createProcessingDocument({ id: documentId, ownerId, filename, storageKey });

  try {
    await uploadPdf(bucket, storageKey, bytes);
  } catch (error) {
    await markDocumentFailed(documentId, ownerId);
    throw error;
  }

  const index = await indexDocument(documentId, ownerId, pages);
  return { documentId, pages, ...index };
}
