import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../errors/app.error.js";

export const notFound: RequestHandler = (_request, _response, next) => {
  next(new AppError(404, "Route not found.", "route_not_found"));
};

export const handleError: ErrorRequestHandler = (error: unknown, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const failure = error instanceof AppError
    ? error
    : new AppError(500, "An unexpected error occurred.", "internal_error");

  if (failure.statusCode >= 500) {
    console.error("API request failed.", {
      method: request.method,
      status: failure.statusCode,
      code: failure.code ?? "internal_error",
      context: failure.logContext,
    });
  }

  response.status(failure.statusCode).json({
    error: failure.message,
    ...(failure.code && { code: failure.code }),
    ...(failure.documentId && { documentId: failure.documentId }),
  });
};
