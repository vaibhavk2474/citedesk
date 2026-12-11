import type { RequestHandler, Response } from "express";
import { AppError } from "../errors/app.error.js";
import type { UserRequestHandler } from "../middleware/request-user.middleware.js";
import { findUserProfile, updateUserProfile } from "../users/user.repository.js";
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from "./auth.cookie.js";
import { refreshSession, signIn, signOut, signUp, type AuthSession } from "./auth.service.js";
import { validateCredentials, validateDisplayName } from "./auth.validation.js";

function sendSession(response: Response, status: number, session: AuthSession) {
  setRefreshCookie(response, session.refreshToken, session.expiresAt);
  response.status(status).json({ user: session.user, accessToken: session.accessToken });
}

export const register: RequestHandler = async (request, response) => {
  const input = { ...validateCredentials(request.body, true), displayName: validateDisplayName(request.body) };
  sendSession(response, 201, await signUp(input));
};

export const login: RequestHandler = async (request, response) => {
  sendSession(response, 200, await signIn(validateCredentials(request.body, false)));
};

export const refresh: RequestHandler = async (request, response) => {
  const session = await refreshSession(readRefreshCookie(request));
  if (session === "in_progress") {
    throw new AppError(409, "This session was just refreshed. Try again.", "refresh_in_progress");
  }
  if (!session) {
    clearRefreshCookie(response);
    throw new AppError(401, "Sign in to continue.", "session_expired");
  }
  sendSession(response, 200, session);
};

export const logout: RequestHandler = async (request, response) => {
  await signOut(readRefreshCookie(request));
  clearRefreshCookie(response);
  response.status(204).end();
};

export const getProfile: UserRequestHandler = async (_request, response) => {
  const user = await findUserProfile(response.locals.userId);
  if (!user) throw new AppError(401, "Sign in to continue.", "session_expired");
  response.json({ user });
};

export const saveProfile: UserRequestHandler = async (request, response) => {
  const user = await updateUserProfile(response.locals.userId, validateDisplayName(request.body));
  if (!user) throw new AppError(401, "Sign in to continue.", "session_expired");
  response.json({ user });
};
