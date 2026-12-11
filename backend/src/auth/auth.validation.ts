import { json, type RequestHandler } from "express";
import { AppError } from "../errors/app.error.js";

const receiveJson = json({ limit: "4kb" });
const minPasswordLength = 10;

export const parseAuthJson: RequestHandler = (request, response, next) => {
  if (!request.is("application/json")) {
    throw new AppError(415, "Send the request as application/json.", "unsupported_media_type");
  }
  receiveJson(request, response, (error: unknown) => {
    if (!error) return next();
    if (typeof error === "object" && "type" in error && error.type === "entity.too.large") {
      return next(new AppError(413, "The account request must be 4 KiB or smaller.", "auth_request_too_large"));
    }
    next(new AppError(400, "The account request body could not be read as JSON.", "invalid_json"));
  });
};

export function validateCredentials(body: unknown, signingUp: boolean) {
  const input = body as { email?: unknown; password?: unknown } | undefined;
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input?.password === "string" ? input.password : "";

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, "Enter a valid email address.", "invalid_email");
  }
  if (!password || Buffer.byteLength(password, "utf8") > 72 || password.includes("\0")) {
    throw new AppError(400, "Enter a password of up to 72 UTF-8 bytes.", "invalid_password");
  }
  if (signingUp && [...password].length < minPasswordLength) {
    throw new AppError(400, `Use at least ${minPasswordLength} characters for your password.`, "invalid_password");
  }
  return { email, password };
}

export function validateDisplayName(body: unknown): string {
  const input = body as { displayName?: unknown } | undefined;
  const displayName = typeof input?.displayName === "string" ? input.displayName.trim() : "";
  if (!displayName || [...displayName].length > 80 || /[\p{Cc}]/u.test(displayName)) {
    throw new AppError(400, "Enter a display name between 1 and 80 characters.", "invalid_display_name");
  }
  return displayName;
}
