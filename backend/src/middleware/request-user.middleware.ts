import type { Request, RequestHandler } from "express";
import { AppError } from "../errors/app.error.js";
import { findUserId } from "../users/user.repository.js";
import { validateUserId } from "../validation/user-id.validation.js";

export type UserRequestHandler<Locals extends Record<string, unknown> = Record<never, never>> = RequestHandler<
  Request["params"],
  unknown,
  unknown,
  Request["query"],
  { userId: string } & Locals
>;

export const resolveRequestUser: UserRequestHandler = async (request, response, next) => {
  response.set("Cache-Control", "no-store");
  const requestedUserId = validateUserId(request.query.userId);
  const userId = await findUserId(requestedUserId).catch((cause: unknown) => {
    throw new AppError(500, "The user could not be checked.", "user_lookup_failed", { cause });
  });
  if (!userId) {
    throw new AppError(404, "No user exists with that userId.", "user_not_found");
  }

  response.locals.userId = userId;
  next();
};
