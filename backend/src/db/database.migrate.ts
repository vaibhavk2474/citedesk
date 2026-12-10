import { readdir, readFile } from "node:fs/promises";
import { pool } from "./database.pool.js";

const migrationsDirectory = new URL("../../migrations/", import.meta.url);

async function migrate() {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true });
  const migrationFiles = entries
    .filter((entry) => entry.isFile() && /^\d{3}_[a-z0-9_]+\.sql$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();

  if (migrationFiles.length === 0) {
    console.error("No numbered SQL migration files were found.");
    process.exitCode = 1;
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    try {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('citedesk:migrations')::bigint)");
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.citedesk_migrations (
          name text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        );
        ALTER TABLE public.citedesk_migrations ENABLE ROW LEVEL SECURITY;
      `);

      const result = await client.query<{ name: string }>("SELECT name FROM public.citedesk_migrations");
      const applied = new Set(result.rows.map((row) => row.name));
      const pending = migrationFiles.filter((name) => !applied.has(name));

      for (const name of pending) {
        const sql = await readFile(new URL(name, migrationsDirectory), "utf8");
        await client.query(sql);
        await client.query("INSERT INTO public.citedesk_migrations (name) VALUES ($1)", [name]);
      }

      await client.query("COMMIT");
      console.log(pending.length ? `Applied migrations: ${pending.join(", ")}` : "Database migrations are up to date.");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

try {
  await migrate();
} catch (error) {
  if (error instanceof Error && "code" in error && error.code === "42P07") {
    console.error("Migration stopped because a table already exists. Check for a migration applied outside db:migrate.");
  } else {
    console.error("Database migration failed. Check the database connection and pending SQL files.");
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
