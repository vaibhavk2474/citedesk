import { pool } from "../db/database.pool.js";

export async function findUserId(userId: string): Promise<string | undefined> {
  const { rows } = await pool.query<{ id: string }>(
    "SELECT id FROM public.users WHERE id = $1",
    [userId],
  );
  return rows[0]?.id;
}
