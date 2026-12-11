import bcrypt from "bcryptjs";
import { withTransaction } from "../db/database.transaction.js";
import { AppError } from "../errors/app.error.js";
import { createUser, findUserByEmail, findUserProfile, type UserProfile } from "../users/user.repository.js";
import {
  createSession, getRefreshTokenState, lockRefreshSession, markRefreshTokenRotated, revokeSession, saveSessionTokens,
} from "./session.repository.js";
import { createSessionTokens, hashToken, isSessionToken, type SessionTokens } from "./session.tokens.js";

export type Credentials = { email: string; password: string };
export type Registration = Credentials & { displayName: string };
export type AuthSession = SessionTokens & { user: UserProfile; expiresAt: Date };

const passwordCost = 12;
// Match the password cost for email addresses with no account.
const dummyPasswordHash = "$2b$12$EGGbRnptQbfWdvH5gwV0E.8I4s3vAZFMmJiYY45/V1fo2iL8YdHei";

export async function signUp({ email, password, displayName }: Registration): Promise<AuthSession> {
  const passwordHash = await bcrypt.hash(password, passwordCost);
  const tokens = createSessionTokens();
  return withTransaction(async (client) => {
    const user = await createUser(client, email, passwordHash, displayName);
    if (!user) throw new AppError(409, "An account already exists for this email.", "email_in_use");
    const session = await createSession(client, user.id);
    await saveSessionTokens(client, session, tokens);
    return { ...tokens, user, expiresAt: session.expiresAt };
  });
}

export async function signIn({ email, password }: Credentials): Promise<AuthSession> {
  const user = await findUserByEmail(email);
  const matches = await bcrypt.compare(password, user?.passwordHash ?? dummyPasswordHash);
  if (!user || !matches) throw new AppError(401, "The email or password is incorrect.", "invalid_credentials");

  const { id, email: userEmail, displayName } = user;
  const tokens = createSessionTokens();
  return withTransaction(async (client) => {
    const session = await createSession(client, id);
    await saveSessionTokens(client, session, tokens);
    return { ...tokens, user: { id, email: userEmail, displayName }, expiresAt: session.expiresAt };
  });
}

export async function refreshSession(refreshToken: string | undefined) {
  if (!isSessionToken(refreshToken)) return null;
  const refreshHash = hashToken(refreshToken);

  return withTransaction(async (client) => {
    const session = await lockRefreshSession(client, refreshHash);
    if (!session) return null;

    // Read the token after acquiring the session lock so a concurrent refresh is visible.
    const token = await getRefreshTokenState(client, refreshHash);
    if (!token) return null;
    if (token.recentlyRotated) return "in_progress" as const;
    if (token.rotated) {
      await revokeSession(client, session.id);
      return null;
    }

    const user = await findUserProfile(session.userId, client);
    if (!user) return null;
    const tokens = createSessionTokens();
    await markRefreshTokenRotated(client, refreshHash);
    await saveSessionTokens(client, session, tokens);
    return { ...tokens, user, expiresAt: session.expiresAt };
  });
}

export async function signOut(refreshToken: string | undefined) {
  if (!isSessionToken(refreshToken)) return;
  await withTransaction(async (client) => {
    const session = await lockRefreshSession(client, hashToken(refreshToken));
    if (session) await revokeSession(client, session.id);
  });
}
