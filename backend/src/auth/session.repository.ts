import type { PoolClient } from "pg";
import { pool } from "../db/database.pool.js";
import { accessTokenLifetimeSeconds, hashToken, type SessionTokens } from "./session.tokens.js";

type Session = { id: string; userId: string; expiresAt: Date };

export async function createSession(client: PoolClient, userId: string): Promise<Session> {
  const { rows } = await client.query<Session>(
    `INSERT INTO public.auth_sessions (user_id) VALUES ($1)
     RETURNING id, user_id AS "userId", expires_at AS "expiresAt"`,
    [userId],
  );
  return rows[0];
}

export async function saveSessionTokens(client: PoolClient, session: Session, tokens: SessionTokens) {
  await client.query(
    `INSERT INTO public.auth_session_tokens (session_id, access_hash, refresh_hash, access_expires_at)
     VALUES ($1, $2, $3, LEAST($4::timestamptz, now() + make_interval(secs => $5)))`,
    [session.id, hashToken(tokens.accessToken), hashToken(tokens.refreshToken), session.expiresAt, accessTokenLifetimeSeconds],
  );
}

export async function findAccessUser(accessToken: string): Promise<string | undefined> {
  const { rows } = await pool.query<{ userId: string }>(
    `SELECT session.user_id AS "userId"
     FROM public.auth_session_tokens AS token JOIN public.auth_sessions AS session ON session.id = token.session_id
     WHERE token.access_hash = $1 AND token.access_expires_at > now()
       AND session.revoked_at IS NULL AND session.expires_at > now()`,
    [hashToken(accessToken)],
  );
  return rows[0]?.userId;
}

export async function lockRefreshSession(client: PoolClient, refreshHash: string): Promise<Session | undefined> {
  const { rows } = await client.query<Session>(
    `SELECT session.id, session.user_id AS "userId", session.expires_at AS "expiresAt"
     FROM public.auth_sessions AS session JOIN public.auth_session_tokens AS token ON session.id = token.session_id
     WHERE token.refresh_hash = $1 AND session.revoked_at IS NULL AND session.expires_at > now()
     FOR UPDATE OF session`,
    [refreshHash],
  );
  return rows[0];
}

export async function getRefreshTokenState(client: PoolClient, refreshHash: string) {
  const { rows } = await client.query<{ rotated: boolean; recentlyRotated: boolean }>(
    `SELECT rotated_at IS NOT NULL AS rotated,
       COALESCE(rotated_at > clock_timestamp() - interval '5 seconds', false) AS "recentlyRotated"
     FROM public.auth_session_tokens WHERE refresh_hash = $1`,
    [refreshHash],
  );
  return rows[0];
}

export async function markRefreshTokenRotated(client: PoolClient, refreshHash: string) {
  await client.query(
    "UPDATE public.auth_session_tokens SET rotated_at = clock_timestamp() WHERE refresh_hash = $1",
    [refreshHash],
  );
}

export async function revokeSession(client: PoolClient, sessionId: string) {
  await client.query("UPDATE public.auth_sessions SET revoked_at = now() WHERE id = $1", [sessionId]);
}
