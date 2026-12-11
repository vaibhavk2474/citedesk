import type { PoolClient } from "pg";
import { pool } from "../db/database.pool.js";

export type UserProfile = { id: string; email: string; displayName: string | null };
const profileColumns = 'id, email, display_name AS "displayName"';

export async function createUser(client: PoolClient, email: string, passwordHash: string, displayName: string) {
  const { rows } = await client.query<UserProfile>(
    `INSERT INTO public.users (email, password_hash, display_name) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING ${profileColumns}`,
    [email, passwordHash, displayName],
  );
  return rows[0];
}

export async function findUserByEmail(email: string) {
  const { rows } = await pool.query<UserProfile & { passwordHash: string }>(
    `SELECT ${profileColumns}, password_hash AS "passwordHash" FROM public.users WHERE email = $1`, [email],
  );
  return rows[0];
}

export async function findUserProfile(userId: string, db: PoolClient | typeof pool = pool) {
  const { rows } = await db.query<UserProfile>(`SELECT ${profileColumns} FROM public.users WHERE id = $1`, [userId]);
  return rows[0];
}

export async function updateUserProfile(userId: string, displayName: string) {
  const { rows } = await pool.query<UserProfile>(
    `UPDATE public.users SET display_name = $2, updated_at = now() WHERE id = $1 RETURNING ${profileColumns}`,
    [userId, displayName],
  );
  return rows[0];
}
