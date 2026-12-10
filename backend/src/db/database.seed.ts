import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { pool } from "./database.pool.js";

const email = "citedesk-dev@example.test";

async function seedUser() {
  const passwordHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);

  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO public.users (email, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [email, passwordHash],
  );

  const user = inserted.rows[0] ?? (
    await pool.query<{ id: string }>("SELECT id FROM public.users WHERE email = $1", [email])
  ).rows[0];

  if (!user) {
    throw new Error("Development user was not available after seeding.");
  }

  console.log(`Development user ID: ${user.id}`);
}

try {
  if (env.nodeEnv === "production") {
    console.error("Development user seeding is disabled when NODE_ENV is production.");
    process.exitCode = 1;
  } else {
    await seedUser();
  }
} catch (error) {
  if (error instanceof Error && "code" in error && error.code === "42P01") {
    console.error("The users table is missing. Run db:migrate first.");
  } else {
    console.error("Development user seed failed. Check the database connection and migration status.");
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
