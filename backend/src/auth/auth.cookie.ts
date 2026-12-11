import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env.js";
import { isSessionToken } from "./session.tokens.js";

const secure = env.nodeEnv === "production";
const cookieName = secure ? "__Host-citedesk_refresh" : "citedesk_refresh";
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure,
  sameSite: "strict",
  path: "/",
};

function clearLegacyDevelopmentCookie(response: Response) {
  if (!secure) response.clearCookie(cookieName, { ...cookieOptions, path: "/api/v1/auth" });
}

export function readRefreshCookie(request: Request): string | undefined {
  const prefix = `${cookieName}=`;
  const entry = request.get("cookie")?.split(";").map((value) => value.trim()).find((value) => value.startsWith(prefix));
  const token = entry?.slice(prefix.length);
  return isSessionToken(token) ? token : undefined;
}

export function setRefreshCookie(response: Response, token: string, expires: Date) {
  clearLegacyDevelopmentCookie(response);
  response.cookie(cookieName, token, { ...cookieOptions, expires });
}

export function clearRefreshCookie(response: Response) {
  clearLegacyDevelopmentCookie(response);
  response.clearCookie(cookieName, cookieOptions);
}
