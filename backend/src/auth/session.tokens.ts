import { createHash, randomBytes } from "node:crypto";

export const accessTokenLifetimeSeconds = 15 * 60;

export function isSessionToken(value: string | undefined): value is string {
  return value !== undefined && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSessionTokens() {
  return {
    accessToken: randomBytes(32).toString("base64url"),
    refreshToken: randomBytes(32).toString("base64url"),
  };
}

export type SessionTokens = ReturnType<typeof createSessionTokens>;
