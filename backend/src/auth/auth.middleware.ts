import type { RequestHandler } from "express";
import { AppError } from "../errors/app.error.js";

const windowMs = 15 * 60_000;
const attempts = new Map<string, number>();
let resetAt = 0;

export const protectAuthMutation: RequestHandler = (request, _response, next) => {
  // Browser cross-origin requests with this header must pass the app's CORS allowlist.
  if (request.get("X-CiteDesk-Auth") !== "1") {
    throw new AppError(403, "The account request is missing its required header.", "auth_request_forbidden");
  }
  next();
};

export const limitCredentialAttempts: RequestHandler = (request, response, next) => {
  const now = Date.now();
  if (now >= resetAt) {
    attempts.clear();
    resetAt = now + windowMs;
  }
  const ip = request.ip ?? "unknown";
  const count = attempts.get(ip) ?? 0;
  if (count >= 20 || (count === 0 && attempts.size >= 10_000)) {
    response.set("Retry-After", String(Math.ceil((resetAt - now) / 1_000)));
    throw new AppError(429, "Too many account attempts. Try again later.", "auth_rate_limited");
  }
  attempts.set(ip, count + 1);
  next();
};
