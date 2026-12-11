import type { Request, RequestHandler } from "express";
import { findAccessUser } from "../auth/session.repository.js";
import { isSessionToken } from "../auth/session.tokens.js";
import { AppError } from "../errors/app.error.js";

export type UserRequestHandler<Locals extends Record<string, unknown> = Record<never, never>> = RequestHandler<
  Request["params"],
  unknown,
  unknown,
  Request["query"],
  { userId: string } & Locals
>;

export const requireUser: UserRequestHandler = async (request, response, next) => {
  response.set("Cache-Control", "no-store");
  const token = /^Bearer ([^ ]+)$/i.exec(request.get("authorization") ?? "")?.[1];
  const userId = isSessionToken(token) ? await findAccessUser(token) : undefined;
  if (!userId) {
    response.set("WWW-Authenticate", "Bearer");
    throw new AppError(401, "Sign in to continue.", "session_expired");
  }

  response.locals.userId = userId;
  next();
};
